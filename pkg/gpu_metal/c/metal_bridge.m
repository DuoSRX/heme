#import <Foundation/Foundation.h>
#import <IOSurface/IOSurface.h>
#import <Metal/Metal.h>
#include <stdatomic.h>
#include "compute.h"

// Each provider has an independent queue and handle set. ARC owns its
// resources. Only registered IOSurface references cross the display ABI.
@interface HemePipeline : NSObject {
@public
    id<MTLComputePipelineState> state;
    MTLSize group;
}
@end
@implementation HemePipeline
@end

@interface HemeBatch : NSObject {
@public
    id<MTLCommandBuffer> command;
    id<MTLComputeCommandEncoder> encoder;
    BOOL committed;
}
@end
@implementation HemeBatch
- (void)dealloc {
    [encoder endEncoding];
    if (committed) [command waitUntilCompleted];
}
@end

@interface HemeContext : NSObject {
@public
    id<MTLDevice> device;
    id<MTLCommandQueue> queue;
    NSMutableDictionary *handles[3];
    NSString *sourceText;
    id<MTLLibrary> library;
}
@end
@implementation HemeContext
@end

static atomic_uint_fast64_t serial = 1;
static uint64_t insert(HemeContext *c, unsigned kind, id object) {
    uint64_t key = atomic_fetch_add(&serial, 1);
    c->handles[kind][@(key)] = object;
    return key;
}

// Never dereference externally supplied integers as context pointers.
static NSMutableDictionary *contexts(void) {
    static NSMutableDictionary *registry;
    static dispatch_once_t once;
    dispatch_once(&once, ^{ registry = [NSMutableDictionary new]; });
    return registry;
}
static HemeContext *contextFor(uint64_t ctx) {
    @synchronized(contexts()) { return contexts()[@(ctx)]; }
}
#define CONTEXT(fallback) \
    @autoreleasepool { HemeContext *c = contextFor(ctx); \
    if (!c) return fallback; \
    @synchronized(c) {
#define END_CONTEXT } }

uint64_t heme_compute_open(void) {
    @autoreleasepool {
        HemeContext *c = [HemeContext new];
        c->device = MTLCreateSystemDefaultDevice();
        if (![c->device supportsFamily:MTLGPUFamilyApple4]) return 0;
        c->queue = [c->device newCommandQueue];
        if (!c->queue) return 0;
        for (int i=0; i<3; ++i) c->handles[i] = [NSMutableDictionary new];
        uint64_t key = atomic_fetch_add(&serial,1);
        @synchronized(contexts()) { contexts()[@(key)] = c; }
        return key;
    }
}
void heme_compute_close(uint64_t ctx) {
    @autoreleasepool { @synchronized(contexts()) { [contexts() removeObjectForKey:@(ctx)]; } }
}
uint64_t heme_compute_count(uint64_t ctx, uint32_t kind) {
    CONTEXT(0)
    return kind < 3 ? c->handles[kind].count : 0;
    END_CONTEXT
}
void heme_compute_destroy(uint64_t ctx, uint32_t kind, uint64_t key) {
    CONTEXT()
    if (kind < 3) [c->handles[kind] removeObjectForKey:@(key)];
    END_CONTEXT
}
uint32_t heme_compute_buffer(uint64_t ctx, uint64_t bytes, uint64_t *key) {
    CONTEXT(UNAVAILABLE)
    if (!bytes || bytes > c->device.maxBufferLength) return OOM;
    id<MTLBuffer> b = [c->device newBufferWithLength:bytes options:MTLResourceStorageModeShared];
    if (!b) return OOM;
    *key = insert(c,0,b);
    return OK;
    END_CONTEXT
}
uint32_t heme_compute_write(uint64_t ctx, uint64_t key, const uint8_t *src, size_t n) {
    CONTEXT(UNAVAILABLE)
    id<MTLBuffer> b = c->handles[0][@(key)];
    if (!b || n > b.length) return INVALID;
    if (n) memcpy(b.contents,src,n);
    return OK;
    END_CONTEXT
}
uint32_t heme_compute_floats(uint64_t ctx, uint64_t key, const float *src, size_t n) {
    return heme_compute_write(ctx,key,(const uint8_t *)src,n*sizeof(float));
}
uint32_t heme_compute_rgb(uint64_t ctx, uint64_t key, const float *src, size_t n, uint64_t stride, uint32_t w, uint32_t h) {
    CONTEXT(UNAVAILABLE)
    id<MTLBuffer> b = c->handles[0][@(key)];
    if (!w || !h || stride < 3ull*w || n < 3ull*w || (h-1) > (n-3ull*w)/stride ||
        (uint64_t)w*h > b.length/16) return INVALID;
    float *dst = b.contents;
    for (size_t y=0; y<h; y++) {
        const float *p = src + y*stride;
        for (size_t x=0; x<w; x++,p+=3,dst+=4) {
            dst[0]=p[0]; dst[1]=p[1]; dst[2]=p[2]; dst[3]=1;
        }
    }
    return OK;
    END_CONTEXT
}
uint32_t heme_compute_read(uint64_t ctx, uint64_t key, uint8_t *dst, size_t n) {
    CONTEXT(UNAVAILABLE)
    id<MTLBuffer> b = c->handles[0][@(key)];
    if (!b || n > b.length) return INVALID;
    if (n) memcpy(dst,b.contents,n);
    return OK;
    END_CONTEXT
}
uint32_t heme_compute_read16(uint64_t ctx, uint64_t key, uint16_t *dst, size_t n) {
    return heme_compute_read(ctx,key,(uint8_t *)dst,2*n);
}
uint32_t heme_compute_read32(uint64_t ctx, uint64_t key, float *dst, size_t n) {
    return heme_compute_read(ctx,key,(uint8_t *)dst,4*n);
}
uint32_t heme_compute_pipeline(uint64_t ctx, const uint8_t *source, size_t n, const uint8_t *entry, size_t len,
                               uint32_t x, uint32_t y, uint32_t z, uint64_t *key) {
    CONTEXT(UNAVAILABLE)
    NSString *text = [[NSString alloc] initWithBytes:source length:n encoding:NSUTF8StringEncoding];
    NSString *name = [[NSString alloc] initWithBytes:entry length:len encoding:NSUTF8StringEncoding];
    if (!text || !name) return COMPILE;
    NSError *error = nil;
    if (![text isEqualToString:c->sourceText]) {
        MTLCompileOptions *options = [MTLCompileOptions new];
        if (@available(macOS 15, *)) {
            options.mathMode = MTLMathModeSafe;
            options.mathFloatingPointFunctions = MTLMathFloatingPointFunctionsPrecise;
        }
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
        else options.fastMathEnabled = NO;
#pragma clang diagnostic pop
        id<MTLLibrary> lib = [c->device newLibraryWithSource:text options:options error:&error];
        if (!lib) { NSLog(@"Heme shader compilation failed: %@",error); return COMPILE; }
        c->sourceText = text;
        c->library = lib;
    }
    id<MTLFunction> fn = [c->library newFunctionWithName:name];
    if (!fn) return COMPILE;
    HemePipeline *p = [HemePipeline new];
    p->state = [c->device newComputePipelineStateWithFunction:fn error:&error];
    if (!p->state) { NSLog(@"Heme pipeline failed: %@",error); return COMPILE; }
    MTLSize max = c->device.maxThreadsPerThreadgroup;
    if (!x || !y || !z || x > max.width || y > max.height || z > max.depth ||
        (uint64_t)x*y*z > p->state.maxTotalThreadsPerThreadgroup) return UNSUPPORTED;
    p->group = MTLSizeMake(x,y,z);
    *key = insert(c,1,p);
    return OK;
    END_CONTEXT
}
uint32_t heme_compute_begin(uint64_t ctx, uint64_t *key) {
    CONTEXT(UNAVAILABLE)
    HemeBatch *batch = [HemeBatch new];
    batch->command = [c->queue commandBuffer];
    batch->encoder = [batch->command computeCommandEncoder];
    if (!batch->encoder) return OOM;
    *key = insert(c,2,batch);
    return OK;
    END_CONTEXT
}

// Validate caller-visible pointer tokens before crossing into CoreFoundation.
static NSMutableDictionary *surfaces(void) {
    static NSMutableDictionary *registry;
    static dispatch_once_t once;
    dispatch_once(&once, ^{ registry = [NSMutableDictionary new]; });
    return registry;
}
static id lookup(uint64_t ptr) {
    @synchronized(surfaces()) { return surfaces()[@(ptr)]; }
}
uint32_t heme_compute_dispatch(uint64_t ctx, uint64_t cmd, uint64_t pipeline, const uint64_t *buffers, size_t n,
                               const uint8_t *push, size_t len, uint32_t x, uint32_t y, uint32_t z, uint64_t surface) {
    CONTEXT(UNAVAILABLE)
    HemeBatch *batch = c->handles[2][@(cmd)];
    HemePipeline *p = c->handles[1][@(pipeline)];
    if (!batch || !batch->encoder || !p || n>30 || len>4096 || !x || !y || !z) return INVALID;
    id<MTLComputeCommandEncoder> e = batch->encoder;
    [e setComputePipelineState:p->state];
    for (size_t i=0; i<n; i++) {
        id<MTLBuffer> b = c->handles[0][@(buffers[i])];
        if (!b) return INVALID;
        [e setBuffer:b offset:0 atIndex:i];
    }
    if (len) [e setBytes:push length:len atIndex:n];
    if (surface) {
        IOSurfaceRef s = (__bridge IOSurfaceRef)lookup(surface);
        if (!s || IOSurfaceIsInUse(s) || IOSurfaceGetWidth(s)!=x || IOSurfaceGetHeight(s)!=y) return INVALID;
        MTLTextureDescriptor *d = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatBGRA8Unorm
            width:x height:y mipmapped:NO];
        d.storageMode = MTLStorageModeShared;
        d.usage = MTLTextureUsageShaderWrite;
        id<MTLTexture> tex = [c->device newTextureWithDescriptor:d iosurface:s plane:0];
        if (!tex) return UNSUPPORTED;
        [e setTexture:tex atIndex:0];
    }
    [e dispatchThreads:MTLSizeMake(x,y,z) threadsPerThreadgroup:p->group];
    return OK;
    END_CONTEXT
}
uint32_t heme_compute_submit(uint64_t ctx, uint64_t cmd) {
    CONTEXT(UNAVAILABLE)
    HemeBatch *b = c->handles[2][@(cmd)];
    if (!b || !b->encoder) return INVALID;
    [b->encoder endEncoding];
    b->encoder = nil;
    [b->command commit];
    b->committed = YES;
    return OK;
    END_CONTEXT
}
uint32_t heme_compute_wait(uint64_t ctx, uint64_t cmd) {
    CONTEXT(UNAVAILABLE)
    HemeBatch *b = c->handles[2][@(cmd)];
    if (!b || !b->committed) return INVALID;
    [b->command waitUntilCompleted];
    if (b->command.status == MTLCommandBufferStatusCompleted) return OK;
    NSLog(@"Heme compute failed: %@",b->command.error);
    return b->command.error.code == MTLCommandBufferErrorOutOfMemory ? OOM : LOST;
    END_CONTEXT
}
uint64_t heme_compute_surface(uint32_t w, uint32_t h) {
    @autoreleasepool {
        if (!w || !h || w>16384 || h>16384) return 0;
        IOSurfaceRef s = IOSurfaceCreate((__bridge CFDictionaryRef)@{
            (id)kIOSurfaceWidth:@(w), (id)kIOSurfaceHeight:@(h),
            (id)kIOSurfaceBytesPerElement:@4, (id)kIOSurfacePixelFormat:@((uint32_t)'BGRA'),
            (id)kIOSurfaceBytesPerRow:@(IOSurfaceAlignProperty(kIOSurfaceBytesPerRow,4ull*w))
        });
        if (!s) return 0;
        uint64_t ptr = (uint64_t)s;
        @synchronized(surfaces()) { surfaces()[@(ptr)] = CFBridgingRelease(s); }
        return ptr;
    }
}
uint32_t heme_compute_busy(uint64_t ptr) {
    @autoreleasepool {
        IOSurfaceRef s = (__bridge IOSurfaceRef)lookup(ptr);
        return !s || IOSurfaceIsInUse(s);
    }
}
void heme_compute_release(uint64_t ptr) {
    @autoreleasepool { @synchronized(surfaces()) { [surfaces() removeObjectForKey:@(ptr)]; } }
}
uint32_t heme_compute_pixels(uint64_t ptr, uint8_t *dst, size_t n) {
    @autoreleasepool {
        IOSurfaceRef s = (__bridge IOSurfaceRef)lookup(ptr);
        if (!s || n != IOSurfaceGetWidth(s)*IOSurfaceGetHeight(s)*4 || IOSurfaceLock(s,kIOSurfaceLockReadOnly,NULL)) return INVALID;
        size_t row = IOSurfaceGetWidth(s)*4;
        for (size_t y=0; y<IOSurfaceGetHeight(s); ++y)
            memcpy(dst+y*row,(uint8_t *)IOSurfaceGetBaseAddress(s)+y*IOSurfaceGetBytesPerRow(s),row);
        IOSurfaceUnlock(s,kIOSurfaceLockReadOnly,NULL);
        return OK;
    }
}
