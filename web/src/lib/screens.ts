/** Screens designed but not built. They work only in the demo, on sample data. */
const planned = ["/messages", "/roadmap"];

export const connected = (pathname: string) => !planned.some((p) => pathname.startsWith(p));

/** Where to go after signing in. */
export const home = "/dashboard";
