# Mayflower 2.0 — fnOS Staging Deployment Design

Status: deployment design only. No NAS connection, container deployment, DNS change, or router change has been performed.

## 1. Environment baseline supplied by owner

- fnOS version: 1.2.1102
- NAS resources: 8 vCPU, 32 GB RAM, 10 TB storage
- Container management: Docker UI and Docker Compose both available
- Existing reverse proxy: none
- Domain: an existing domain is available; a dedicated test subdomain can be created
- Production site: existing GitHub Pages deployment must remain untouched during development

## 2. Recommended topology

Use a dedicated test hostname such as dev.mayflower.cn100.top (final name subject to owner DNS choice).

External client
  -> DNS record for the test hostname
  -> router/firewall ingress (only if public inbound access is available)
  -> Caddy reverse proxy with managed HTTPS
  -> static Nginx web container
  -> (future, optional) API container

The browser downloads the static application and performs Three.js rendering locally. The NAS serves files; it does not render the 3D scene for visitors.

## 3. Why Caddy first

Caddy is recommended over a full Nginx Proxy Manager installation for this single-site staging use case:
- automatic certificate issuance and renewal for configured public hostnames;
- HTTP-to-HTTPS redirection by default;
- a small text configuration and no separate proxy-management database;
- straightforward Docker network routing.

Nginx Proxy Manager remains a reasonable alternative if the owner prefers a graphical interface to manage several unrelated applications. Do not run multiple reverse proxies on the same public ports.

Caddy automatic public HTTPS normally requires correct DNS and public reachability on ports 80/443, or an explicitly configured DNS-01 challenge. DNS-01 requires provider-specific automation credentials with narrowly scoped permissions. Do not assume it is available until the DNS provider is known.

## 4. fnOS port conflict gate

Before deployment, inspect fnOS Security settings and current listeners. Official fnOS documentation describes configurable HTTP/HTTPS ports and optional occupation/redirection of 80/443. Do not blindly bind a proxy to host ports 80/443 or change fnOS system ports.

Preferred sequence:
1. Inspect current fnOS HTTP/HTTPS port settings and whether 80/443 redirection is enabled.
2. Inspect router port-forwarding capability and existing rules.
3. Select non-conflicting NAS host ports for the proxy if fnOS owns 80/443.
4. If the router permits, forward public TCP 80/443 to the chosen proxy host ports.
5. If public inbound ports are unavailable, use DNS-01 with a supported provider or a separately secured tunnel/VPS ingress. Do not expose fnOS administration.

## 5. Container separation

Recommended Compose project: mayflower2-staging

- caddy: reverse proxy and TLS termination; persistent certificate/data/config volume.
- web: Nginx serving only the built frontend files; no privileged NAS mounts.
- api: not deployed in the first static-only milestone.
- database: not deployed until a concrete persistence requirement exists.

Use an internal Docker network between Caddy and web. Publish only the proxy ingress ports. Keep the proxy admin/control interface unexposed. Run containers with restart policies, read-only filesystem where practical, dropped capabilities, and no-new-privileges where compatible.

## 6. Suggested NAS directory layout

Choose and verify the actual storage volume before creating directories. The following is a logical layout, not a confirmed fnOS mount path:

/<verified-volume>/docker/mayflower2/
  staging/
    caddy/
      Caddyfile
      data/
      config/
    web/
      html/
    logs/
  backups/

Do not mount the whole NAS filesystem into the web or proxy containers. Mount only the application directory and required persistent Caddy data.

## 7. Frontend build and release flow

1. Work on Git branch mayflower-2.0/audit (or a dedicated implementation branch created after review).
2. Build the frontend in CI or a controlled build environment.
3. Publish immutable build output to the staging web directory/image.
4. Verify the staging hostname, TLS certificate, cache headers, 404 behavior, and asset paths.
5. Test on desktop and real phones.
6. Record the exact tested commit and image digest.
7. Production cutover is a separate, explicit approval step.

The current site remains on GitHub Pages until a release is accepted.

## 8. Initial security policy

- No public exposure of fnOS management ports (official defaults have changed across fnOS releases; verify this machine's actual settings).
- No Docker socket mount into the site containers.
- No NAS administrator credentials in frontend source, environment variables visible to the browser, or localStorage.
- No public database port.
- CORS allow only the required origins if an API is added.
- Keep logs and backups private; restrict access to Caddy's persistent certificate data.
- Use a staging hostname and separate configuration from production.

## 9. Resource sizing

For a static 3D site, 8 vCPU / 32 GB RAM is more than adequate for the web-serving role under ordinary personal-site traffic. GPU rendering happens on the visitor's device, not the NAS. The primary resource concern is disk space for source assets, build artifacts, logs, and backups—not CPU rendering capacity.

Do not allocate a database or large memory limits before measurements. Start with modest container reservations/limits and monitor actual usage.

## 10. Deployment acceptance checklist

- [ ] Confirm NAS storage volume and create staging directory
- [ ] Confirm DNS provider and create test hostname record
- [ ] Determine public IPv4/IPv6 reachability and CGNAT status
- [ ] Inspect router ingress and fnOS 80/443 ownership/redirection
- [ ] Choose HTTP-01/TLS-ALPN or DNS-01 certificate method
- [ ] Deploy Caddy and Nginx in isolated Compose project
- [ ] Verify TLS, renewal persistence, and HTTP redirect
- [ ] Verify no management/database ports are public
- [ ] Verify rollback by stopping staging project
- [ ] Run browser and mobile acceptance tests

## 11. Outstanding inputs

The next deployment decision depends on:
- DNS provider (for example, Cloudflare or another registrar DNS);
- whether the NAS has a public IPv4, globally reachable IPv6, or is behind CGNAT;
- whether router port forwarding is available;
- fnOS's current configured HTTP/HTTPS ports and 80/443 redirection state;
- actual NAS volume path for Docker data.
