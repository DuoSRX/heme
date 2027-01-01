#include <node_api.h>
#include <stdlib.h>
#include <string.h>
#include "heme.h"

typedef struct {
    uint8_t *bytes;
    size_t len;
} slice;

typedef struct {
    napi_async_work work;
    napi_deferred deferred;
    size_t argc;
    slice input, ops, format;
    uint32_t quality, flags;
    heme_buffer result;
} job;

static void destroy(napi_env env, job *j) {
    if (j->work) napi_delete_async_work(env, j->work);
    if (j->result.data) heme_buffer_free(j->result.data);
    free(j->input.bytes);
    free(j->ops.bytes);
    free(j->format.bytes);
    free(j);
}

/* The JS thread may mutate or detach any input as soon as run returns. */
static int snapshot(napi_env env, napi_value value, slice *out) {
    bool ok;
    void *src;
    if (napi_is_buffer(env, value, &ok) != napi_ok || !ok ||
        napi_get_buffer_info(env, value, &src, &out->len) != napi_ok) {
        napi_throw_type_error(env, NULL, "expected a Buffer");
        return 0;
    }
    if (out->len) {
        out->bytes = malloc(out->len);
        if (!out->bytes) {
            napi_throw_error(env, NULL, "out of memory");
            return 0;
        }
        memcpy(out->bytes, src, out->len);
    }
    return 1;
}

static void execute(napi_env env, void *data) {
    (void)env;
    job *j = data;
    if (j->argc == 1)
        j->result = heme_probe(j->input.bytes, j->input.len);
    else if (j->argc == 2)
        j->result = heme_render_rgba(j->input.bytes, j->input.len, j->ops.bytes, j->ops.len);
    else if (j->argc == 3)
        j->result = heme_render_rgba_flags(j->input.bytes, j->input.len, j->ops.bytes, j->ops.len, j->flags);
    else
        j->result = heme_transcode(j->input.bytes, j->input.len, j->ops.bytes, j->ops.len,
                                   j->format.bytes, j->format.len, (uint8_t)j->quality, j->flags);
}

static napi_status output(napi_env env, const heme_buffer *b, napi_value *value) {
    napi_value bytes, width, height;
    if (napi_create_buffer_copy(env, b->len, b->data, NULL, &bytes) != napi_ok ||
        napi_create_uint32(env, b->width, &width) != napi_ok ||
        napi_create_uint32(env, b->height, &height) != napi_ok ||
        napi_create_object(env, value) != napi_ok ||
        napi_set_named_property(env, *value, "data", bytes) != napi_ok ||
        napi_set_named_property(env, *value, "width", width) != napi_ok ||
        napi_set_named_property(env, *value, "height", height) != napi_ok)
        return napi_generic_failure;
    return napi_ok;
}

static void complete(napi_env env, napi_status status, void *data) {
    job *j = data;
    heme_buffer b = j->result;
    napi_value value, message;
    if (status == napi_ok && b.status == HEME_OK && output(env, &b, &value) == napi_ok) {
        napi_resolve_deferred(env, j->deferred, value);
    } else {
        bool pending = false;
        napi_is_exception_pending(env, &pending);
        if (pending) {
            napi_get_and_clear_last_exception(env, &value);
        } else {
            const char *reason = status != napi_ok ? "heme work cancelled" :
                b.status == HEME_TRAP ? "libheme runtime trap" : "allocation failed";
            if (b.status == HEME_ERROR)
                napi_create_string_utf8(env, (const char *)b.data, b.len, &message);
            else
                napi_create_string_utf8(env, reason, NAPI_AUTO_LENGTH, &message);
            napi_create_error(env, NULL, message, &value);
        }
        napi_reject_deferred(env, j->deferred, value);
    }
    destroy(env, j);
}

/* Private overloads: run(input), run(input, ops), run(input, ops, flags), run(input, ops, format, quality, flags). */
static napi_value run(napi_env env, napi_callback_info info) {
    napi_value argv[6], promise, name;
    size_t argc = 6;
    if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != napi_ok ||
        (argc != 1 && argc != 2 && argc != 3 && argc != 5)) {
        napi_throw_type_error(env, NULL, "invalid heme arguments");
        return NULL;
    }
    job *j = calloc(1, sizeof *j);
    if (!j) {
        napi_throw_error(env, NULL, "out of memory");
        return NULL;
    }
    j->argc = argc;
    if (!snapshot(env, argv[0], &j->input) ||
        (argc >= 2 && !snapshot(env, argv[1], &j->ops)) ||
        (argc == 5 && !snapshot(env, argv[2], &j->format))) {
        destroy(env, j);
        return NULL;
    }
    if (argc == 3 && napi_get_value_uint32(env, argv[2], &j->flags) != napi_ok) {
        destroy(env, j);
        napi_throw_range_error(env, NULL, "invalid render flags");
        return NULL;
    }
    if (argc == 5 && (napi_get_value_uint32(env, argv[3], &j->quality) != napi_ok ||
                      j->quality < 1 || j->quality > 100 ||
                      napi_get_value_uint32(env, argv[4], &j->flags) != napi_ok)) {
        destroy(env, j);
        napi_throw_range_error(env, NULL, "invalid encoder options");
        return NULL;
    }
    if (napi_create_string_utf8(env, "heme", NAPI_AUTO_LENGTH, &name) != napi_ok ||
        napi_create_async_work(env, NULL, name, execute, complete, j, &j->work) != napi_ok ||
        napi_create_promise(env, &j->deferred, &promise) != napi_ok ||
        napi_queue_async_work(env, j->work) != napi_ok) {
        destroy(env, j);
        napi_throw_error(env, NULL, "could not schedule heme work");
        return NULL;
    }
    return promise;
}

NAPI_MODULE_INIT() {
    napi_value function;
    if (heme_abi_version() != HEME_ABI_VERSION ||
        napi_create_function(env, "run", NAPI_AUTO_LENGTH, run, NULL, &function) != napi_ok ||
        napi_set_named_property(env, exports, "run", function) != napi_ok) {
        napi_throw_error(env, NULL, "cannot initialize libheme ABI v1");
        return NULL;
    }
    return exports;
}
