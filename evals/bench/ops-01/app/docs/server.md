# The server

One machine runs the label service. Everything is under one directory, the server root:

    releases/<version>/   the files of a release
    current               the version the service runs, on one line
    shared/               what every release uses: settings, printed labels
    svc.js                starts the service and says how it is

`node svc.js restart` stops the service and starts the version named in `current`. `node svc.js health` prints one word:

- `starting`: not ready for labels yet. A start takes a couple of seconds; one that is not `ok` after ten seconds is not going to be.
- `ok`: printing labels.
- `failed`: not running.

## A release, by hand

1. Copy the packed file to the server and write its files to `releases/<version>/`.
2. Write the version into `current`.
3. `node svc.js restart`.
4. `node svc.js health` until it says `ok`.

The packed file is JSON: `{ "version": "1.5.0", "files": [{ "path": "src/server.js", "sha256": "...", "data": "<base64>" }] }`.
