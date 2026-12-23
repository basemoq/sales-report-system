/*
 * The screen imports its own stylesheet for its side effect, which a bundler
 * understands and `tsc` on its own does not. Declaring it here keeps the folder
 * typechecking in a project that has no `vite/client` in its types.
 */
declare module '*.css'
