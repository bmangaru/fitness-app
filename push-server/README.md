# Suite push server

A Cloudflare Worker that turns Lift's Lock Screen card green the moment a rest ends, using
Apple's push service. Setup steps are in the Round 13 notes. Secrets are never stored here:

- `APNS_KEY`: the whole `AuthKey_J4MHSMU4J3.p8` file
- `LIFT_SECRET`: Lift's own key (also entered once in Lift → Setup → Push server)
