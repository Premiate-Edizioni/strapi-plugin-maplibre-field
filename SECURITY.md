# Security Policy

## Supported versions

Security fixes are provided for the latest `1.x` release of
`@premiate/strapi-plugin-maplibre-field`.

## Reporting a vulnerability

Please **do not** open a public GitHub issue for security problems.

Report vulnerabilities privately through GitHub's
[Private Vulnerability Reporting](https://github.com/Premiate-Edizioni/strapi-plugin-maplibre-field/security/advisories/new)
(Security → Report a vulnerability). This opens a private advisory visible only to the maintainers
and the reporter.

Please include:

- the plugin version and the Strapi version;
- a description of the vulnerability and its impact;
- steps to reproduce, or a proof of concept;
- any suggested fix, if you have one.

You should receive an acknowledgement as soon as possible. Fixes and disclosure are coordinated through the private advisory.

## Scope

This policy covers the plugin code and the endpoints it exposes:

- `GET /maplibre-field/worker/:file` — unauthenticated by design, serves only the whitelisted
  maplibre-gl worker files;
- `GET /maplibre-field/config` — requires an authenticated admin user.

Vulnerabilities in Strapi, MapLibre GL JS, PMTiles, map providers, or other third-party services
are out of scope here and should be reported to their respective maintainers.
