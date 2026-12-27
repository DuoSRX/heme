{
  "variables": {
    "heme_lib_dir%": "<!(node -p \"process.env.HEME_LIB_DIR || '/usr/local/lib'\")",
    "heme_include_dir%": "<!(node -p \"process.env.HEME_INCLUDE_DIR || '../c'\")"
  },
  "targets": [{
    "target_name": "heme",
    "sources": ["src/heme_napi.c"],
    "include_dirs": ["<(heme_include_dir)"],
    "libraries": ["-L<(heme_lib_dir)", "-lheme", "-Wl,-rpath,<(heme_lib_dir)"]
  }]
}
