/**
 * System area `database`: a SQLite file that is not Timon's. A package has no
 * native module of its own, and only ever reads such a file: nothing it does
 * can create it or write to it. Its own data goes in `ctx.sql`.
 */

/** What `timon.database` holds. */
export interface SystemDatabase {

}
