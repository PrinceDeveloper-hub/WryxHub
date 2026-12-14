(module
  (memory (export "memory") 1)
  ;; Output buffer pointer at global index 0
  (global (export "wryx_out_ptr") (mut i32) (i32.const 0))

  ;; HTML strings stored in data section
  (data (i32.const 1024) "<!DOCTYPE html><html class=\"dark\"><head><meta charset=\"utf-8\"><style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:'JetBrains Mono','Fira Code',monospace;background:#0d0d0d;color:#e0e0e0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden}.boot-container{text-align:center}.logo{font-size:3rem;font-weight:700;margin-bottom:2rem;background:linear-gradient(135deg,#6366f1,#ec4899,#f59e0b);-webkit-background-clip:text;-webkit-text-fill-color:transparent}.progress-bar{width:400px;height:4px;background:#1e1e1e;border-radius:2px;overflow:hidden;margin:2rem auto}.progress-fill{height:100%;background:linear-gradient(90deg,#6366f1,#ec4899);width:100%;transition:width 0.3s ease}.status{margin-top:1.5rem;font-size:0.9rem;color:#888}.spinner{width:40px;height:40px;border:3px solid #1e1e1e;border-top-color:#6366f1;border-radius:50%;animation:spin 1s linear infinite;margin:2rem auto}@keyframes spin{to{transform:rotate(360deg)}}.version{margin-top:3rem;font-size:0.7rem;color:#444}</style></head><body><div class=\"boot-container\"><div class=\"logo\">WryxOS</div><div class=\"spinner\"></div><div class=\"progress-bar\"><div class=\"progress-fill\" style=\"width: 100%\"></div></div><div class=\"status\">Ready!</div><div class=\"version\">WryxOS 0.1.0-wasm | WebAssembly Runtime</div></div></body></html>")

  (func (export "wryx_alloc") (param i32) (result i32)
    local.get 0
    memory.grow
    i32.const 65536
    i32.mul
  )

  (func (export "wryx_dealloc") (param i32 i32)
  )

  (func (export "wryx_init") (param i32 i32)
  )

  (func (export "wryx_render") (result i32)
    ;; Copy HTML from data section (offset 1024) to output buffer (offset 0)
    i32.const 1024  ;; source
    i32.const 0     ;; dest
    i32.const 1450  ;; length of HTML string
    memory.copy
    ;; Set output pointer to start of buffer (global 0)
    i32.const 0
    global.set 0
    ;; Return length
    i32.const 1450
  )

  (func (export "wryx_is_dark") (result i32)
    i32.const 1
  )

  (func (export "wryx_is_launching") (result i32)
    i32.const 1
  )

  (func (export "wryx_get_screen") (result i32)
    i32.const 0
  )

  (func (export "wryx_dispatch_action") (param i32 i32)
  )

  (func (export "wryx_set_input") (param i32 i32 i32 i32) (result i32)
    i32.const 0
  )

  (func (export "wryx_submit_form") (param i32 i32)
  )

  (func (export "wryx_terminal_history") (param i32) (result i32)
    i32.const 0
  )

  (func (export "wryx_tick_boot") (result i32)
    i32.const 0
  )

  (func (export "wryx_set_clock") (param i32 i32)
  )
)