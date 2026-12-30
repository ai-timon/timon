/** The build inlines these images: an import is a `data:` address. */
declare module '*.webp' {
  const src: string;
  export default src;
}
