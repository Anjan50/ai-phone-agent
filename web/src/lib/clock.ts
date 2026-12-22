import { MOCK_NOW_MINUTES, MOCK_TODAY } from "./mock/clock";

/** Today's date at the business, as YYYY-MM-DD. */
export const today = () => MOCK_TODAY;
/** Minutes after midnight at the business, right now. */
export const nowMinutes = () => MOCK_NOW_MINUTES;
