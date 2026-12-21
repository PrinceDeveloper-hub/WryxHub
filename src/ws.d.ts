// The app typecheck pulls companion/windows TS files through
// src/utils/wryxBridgeLinux.test.ts. That project has its own @types/ws
// install, so declare the module for the root program without adding a dep.
declare module 'ws';
