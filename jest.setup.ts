;(process.env as Record<string, string | undefined>).NODE_ENV = "test"
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
