/** Screens that read real data. The others work only in the demo; add a path here when its data is connected. */
const real = ["/follow-ups"];

export const connected = (pathname: string) => real.some((p) => pathname.startsWith(p));

/** Where to go after signing in. */
export const home = "/follow-ups";
