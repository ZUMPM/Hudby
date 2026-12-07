# Base44 Project

Use this repository to run and edit the app locally, then publish changes back through Base44.

Any change pushed to the repo will also be reflected in the Base44 Builder.

## Prerequisites

1. Clone the repository using the project's Git URL.
2. Navigate to the project directory.
3. Install dependencies: `npm install`.
4. Install the Base44 CLI: `npm install -g base44@latest`.
5. Install [Deno](https://docs.deno.com/runtime/getting_started/installation/) — the local Base44 backend runs on it.

Run `base44 --help` (or see the [CLI reference](https://docs.base44.com/developers/references/cli/commands/introduction)) for the full command surface.

## Run Locally

Three commands, from the project root:

```bash
base44 login   # one-time per machine
base44 link    # one-time per clone
base44 dev     # local backend + frontend together
```

Open the frontend URL that `base44 dev` prints (typically `http://localhost:5173`).

Notes:

- **Every fresh clone needs `base44 link`.** It writes `base44/.app.jsonc` (the app-id pointer), which is deliberately gitignored. Your app id is in the Builder URL (`app.base44.com/apps/<id>/...`); `base44 link --help` shows the non-interactive flags.
- **`base44 dev` runs the frontend for you** (via `site.serveCommand` in this repo's `base44/config.jsonc`) — never run `npm run dev` yourself: alone it serves a UI with no backend behind it (`[base44] Proxy not enabled`, every `/api` call fails), and alongside `base44 dev` the second Vite silently takes the next port and you end up looking at the wrong one.
- **The app must be published at least once for the UI to load under `base44 dev`.** The frontend boots by fetching app settings from the hosted app; before the first publish that fails and every page redirects to login. The local API works regardless.
- Entities, functions, and auth run locally — entity data is **in-memory only**, wiped when `base44 dev` restarts. Everything else (Core integrations, OAuth login) is forwarded to your deployed app. Full breakdown: [Local development overview](https://docs.base44.com/developers/backend/overview/local-dev/local-development-overview).

## Frontend Only, Hosted Backend

To work on just the frontend against your app's live hosted backend:

```bash
base44 dev --remote
```

⚠️ In this mode writes go to your app's **production data** — plain `base44 dev` keeps everything local.

## Publish Your Changes

After pushing your changes to git, open the Base44 dashboard and publish the app:

```bash
base44 dashboard open
```

This repo syncs to Base44 through git, so publish from the dashboard rather than `base44 deploy` — a CLI deploy ships your local tree directly, bypassing the sync, and the deployed state silently diverges from the repo.

## Docs & Support

GitHub integration: [https://docs.base44.com/developers/app-code/local-development/github](https://docs.base44.com/developers/app-code/local-development/github)

Local development: [https://docs.base44.com/developers/backend/overview/local-dev/local-development-overview](https://docs.base44.com/developers/backend/overview/local-dev/local-development-overview)

Support: [https://app.base44.com/support](https://app.base44.com/support)




BELOW IS VIDEO HTML


<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Video Studio</title><link rel="icon" href="data:image/svg+xml,&lt;svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'&gt;&lt;text y='16' font-size='16'&gt;🎬&lt;/text&gt;&lt;/svg&gt;"><style>:root{--hudby-bg-rgb:248 249 251;--hudby-surface-rgb:255 255 255;--hudby-surface-2-rgb:244 245 248;--hudby-surface-3-rgb:236 237 243;--hudby-border-rgb:226 228 235;--hudby-text-rgb:30 30 40;--hudby-text-bright-rgb:15 15 25;--hudby-muted-rgb:112 114 126;--hudby-accent-rgb:124 58 237;--hudby-accent-bright-rgb:167 139 250;--hudby-success-rgb:34 197 94;--hudby-warning-rgb:245 158 11;--hudby-danger-rgb:239 68 68;color-scheme:light}
:root.dark,:root[data-theme="dark"]{--hudby-bg-rgb:10 10 12;--hudby-surface-rgb:19 19 22;--hudby-surface-2-rgb:27 27 30;--hudby-surface-3-rgb:38 38 43;--hudby-border-rgb:44 44 52;--hudby-text-rgb:229 229 234;--hudby-text-bright-rgb:250 250 252;--hudby-muted-rgb:140 140 152;--hudby-accent-rgb:139 92 246;--hudby-accent-bright-rgb:167 139 250;--hudby-success-rgb:52 211 153;--hudby-warning-rgb:251 191 36;--hudby-danger-rgb:248 113 113;color-scheme:dark}
@media (prefers-color-scheme:dark){:root:not(.light):not(.dark):not([data-theme="light"]){--hudby-bg-rgb:10 10 12;--hudby-surface-rgb:19 19 22;--hudby-surface-2-rgb:27 27 30;--hudby-surface-3-rgb:38 38 43;--hudby-border-rgb:44 44 52;--hudby-text-rgb:229 229 234;--hudby-text-bright-rgb:250 250 252;--hudby-muted-rgb:140 140 152;--hudby-accent-rgb:139 92 246;--hudby-accent-bright-rgb:167 139 250;--hudby-success-rgb:52 211 153;--hudby-warning-rgb:251 191 36;--hudby-danger-rgb:248 113 113;color-scheme:dark}}

*{box-sizing:border-box}html,body{height:100%}*{scrollbar-width:thin;scrollbar-color:rgb(var(--hudby-muted-rgb)/.32) transparent}
body{margin:0;background:rgb(var(--hudby-bg-rgb));color:rgb(var(--hudby-text-rgb));font:13px/1.5 Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
button,input,select,textarea{font:inherit;color:inherit}button{cursor:pointer;background:none;border:0;padding:0;text-align:inherit}h1,h2,h3,p{margin:0}svg{flex:0 0 auto}
:where(button,input,select,textarea,summary,[tabindex]):focus-visible{outline:2px solid rgb(var(--hudby-accent-rgb)/.7);outline-offset:2px}
.studio{height:100vh;display:flex;flex-direction:column;gap:16px;padding:20px 24px;max-width:1720px;margin:0 auto;min-height:0}
.top{display:flex;align-items:center;justify-content:space-between;gap:16px;flex:0 0 auto}
.ttl{display:flex;align-items:center;gap:14px;min-width:0}.tmark{width:40px;height:40px;border-radius:11px;display:grid;place-items:center;background:rgb(var(--hudby-accent-rgb)/.14);color:rgb(var(--hudby-accent-bright-rgb));border:1px solid rgb(var(--hudby-accent-rgb)/.3)}
h1{font-size:20px;font-weight:620;letter-spacing:-.022em;line-height:1.2;color:rgb(var(--hudby-text-bright-rgb))}.sub{font-size:13px;color:rgb(var(--hudby-muted-rgb));margin-top:2px}
.live{display:inline-flex;align-items:center;gap:8px;height:30px;padding:0 12px;border:1px solid rgb(var(--hudby-border-rgb));border-radius:99px;font-size:12px;font-weight:540;color:rgb(var(--hudby-muted-rgb));white-space:nowrap}.dot{width:7px;height:7px;border-radius:50%;background:rgb(var(--hudby-success-rgb));box-shadow:0 0 8px rgb(var(--hudby-success-rgb)/.7)}
.body{display:grid;grid-template-columns:250px minmax(0,1fr) 344px;gap:16px;flex:1;min-height:0}
.card{background:rgb(var(--hudby-surface-rgb));border:1px solid rgb(var(--hudby-border-rgb));border-radius:16px;min-height:0;min-width:0;display:flex;flex-direction:column;overflow:hidden}
/* tools */
.srch{display:flex;align-items:center;gap:8px;height:38px;margin:12px 12px 4px;padding:0 12px;border:1px solid rgb(var(--hudby-border-rgb));border-radius:10px;background:rgb(var(--hudby-surface-2-rgb)/.6);color:rgb(var(--hudby-muted-rgb))}.srch input{flex:1;min-width:0;border:0;outline:0;background:none;font-size:13px;color:rgb(var(--hudby-text-bright-rgb))}.srch:focus-within{border-color:rgb(var(--hudby-accent-rgb)/.55);box-shadow:0 0 0 3px rgb(var(--hudby-accent-rgb)/.12)}
.tl{flex:1;min-height:0;overflow-y:auto;padding:4px 8px 12px;scrollbar-width:thin}
.tgh{padding:16px 10px 6px;font-size:12px;font-weight:560;color:rgb(var(--hudby-muted-rgb));display:flex;justify-content:space-between}
.ti{display:flex;align-items:center;gap:10px;width:100%;min-height:38px;padding:5px 8px;border-radius:10px;color:rgb(var(--hudby-text-rgb));font-weight:500;transition:background .14s}
.ti .ic{width:24px;height:24px;border-radius:8px;display:grid;place-items:center;background:none;color:rgb(var(--hudby-muted-rgb));transition:.14s}
.ti span.n{flex:1;min-width:0;line-height:1.25}.ti:hover{background:rgb(var(--hudby-surface-2-rgb))}
.ti.on{background:rgb(var(--hudby-accent-rgb)/.11);color:rgb(var(--hudby-text-bright-rgb))}.ti.on .ic{background:none;color:rgb(var(--hudby-accent-bright-rgb))}
.ti em{font-style:normal;font-size:10.5px;font-weight:560;padding:1px 7px;border-radius:99px;background:none;color:rgb(var(--hudby-muted-rgb));border:1px solid rgb(var(--hudby-border-rgb))}
.none{padding:20px 12px;color:rgb(var(--hudby-muted-rgb));text-align:center}
/* canvas */
.chead{display:flex;align-items:center;gap:14px;padding:14px 20px;border-bottom:1px solid rgb(var(--hudby-border-rgb)/.8);flex:0 0 auto}
.chead h2{font-size:16px;font-weight:600;letter-spacing:-.01em;color:rgb(var(--hudby-text-bright-rgb))}.chead p{font-size:13px;color:rgb(var(--hudby-muted-rgb));margin-top:1px}.chead .sp{flex:1}
.chead .need{display:inline-flex;align-items:center;gap:7px;font-size:12px;color:rgb(var(--hudby-muted-rgb));padding:5px 10px;border:1px solid rgb(var(--hudby-border-rgb));border-radius:99px;white-space:nowrap}
.stage{flex:1;min-height:0;overflow-y:auto;padding:20px 14px 24px 20px;display:flex;flex-direction:column;gap:18px;scrollbar-width:thin;background:none;scrollbar-gutter:stable}#intro{display:flex;flex-direction:column;gap:18px}#intro:empty{display:none}
#feed{display:flex;flex-direction:column;gap:16px}#ctop:empty{display:none}

.cbox{border:1px solid rgb(var(--hudby-border-rgb));border-radius:14px;background:rgb(var(--hudby-surface-rgb));transition:.16s}.cbox:focus-within{border-color:rgb(var(--hudby-accent-rgb)/.55);box-shadow:0 0 0 3px rgb(var(--hudby-accent-rgb)/.12)}

textarea.pr{display:block;width:100%;resize:none;border:0;outline:0;background:none;padding:14px 16px 6px;font-size:14.5px;line-height:1.65;color:rgb(var(--hudby-text-bright-rgb));max-height:220px}textarea.pr::placeholder{color:rgb(var(--hudby-muted-rgb)/.8)}

.slots{display:flex;gap:10px;padding:12px 12px 0;flex-wrap:wrap}
.slot{position:relative;width:64px;height:64px;border-radius:11px;border:1.5px dashed rgb(var(--hudby-border-rgb));display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;text-align:center;font-size:10.5px;line-height:1.15;color:rgb(var(--hudby-muted-rgb));background:rgb(var(--hudby-surface-2-rgb)/.5);padding:4px;transition:.14s;background-size:cover;background-position:center}.slot:hover{border-color:rgb(var(--hudby-accent-rgb)/.7);color:rgb(var(--hudby-text-rgb))}.slot.has{border-style:solid;border-color:rgb(var(--hudby-accent-rgb)/.6)}.slot:has(.rq){border-color:rgb(var(--hudby-accent-rgb)/.55)}
.slot i{font-style:normal;opacity:.75}.slot i.rq{color:rgb(var(--hudby-accent-bright-rgb));opacity:1;font-weight:650}
.slot img,.slot video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:10px}.slot .nm{position:absolute;left:3px;right:3px;bottom:3px;padding:1px 5px;border-radius:6px;background:rgb(0 0 0/.65);color:#fff;font-size:9.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sx{position:absolute;top:-7px;right:-7px;width:20px;height:20px;border-radius:50%;background:rgb(var(--hudby-surface-rgb));border:1px solid rgb(var(--hudby-border-rgb));display:grid;place-items:center;z-index:2}.sx:hover{color:rgb(var(--hudby-danger-rgb));border-color:rgb(var(--hudby-danger-rgb)/.7)}
.cons{display:flex;gap:10px;margin:4px 16px 0;font-size:12.5px;color:rgb(var(--hudby-muted-rgb))}.cons input{accent-color:rgb(var(--hudby-accent-rgb));margin-top:3px}
.crow{display:flex;align-items:center;gap:10px;padding:8px 10px 10px 14px}.sum{display:flex;gap:6px;flex-wrap:wrap;flex:1;min-width:0;align-items:center}
.sc{display:inline-flex;align-items:center;height:26px;padding:0 10px;border-radius:99px;background:rgb(var(--hudby-surface-2-rgb));border:0;font-size:12px;font-weight:540;color:rgb(var(--hudby-text-rgb));white-space:nowrap}
.why{font-size:12.5px;color:rgb(var(--hudby-muted-rgb))}.cnt{font-size:12px;color:rgb(var(--hudby-muted-rgb));font-variant-numeric:tabular-nums;white-space:nowrap}
.gen{display:inline-flex;align-items:center;gap:12px;height:38px;padding:0 6px 0 18px;border-radius:10px;font-weight:600;font-size:14px;color:#fff;background:rgb(var(--hudby-accent-rgb));box-shadow:0 1px 2px rgb(0 0 0/.35);transition:.14s;white-space:nowrap}.gen:hover:not(:disabled){filter:none;background:rgb(var(--hudby-accent-bright-rgb))}.gen:active:not(:disabled){transform:translateY(1px)}.gen:disabled{opacity:.4;cursor:not-allowed;box-shadow:none;filter:grayscale(.3)}
.gc2{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 10px;border-radius:8px;background:rgb(0 0 0/.18);font-size:12.5px;font-weight:600;font-variant-numeric:tabular-nums}
/* side */
.tabs{display:grid;grid-template-columns:1fr 1fr;gap:2px;margin:12px 12px 0;padding:3px;background:rgb(var(--hudby-surface-2-rgb));border:1px solid rgb(var(--hudby-border-rgb));border-radius:11px;flex:0 0 auto}.tabs button{height:32px;border-radius:8px;color:rgb(var(--hudby-muted-rgb));font-weight:600;text-align:center}.tabs button.on{background:rgb(var(--hudby-surface-rgb));color:rgb(var(--hudby-text-bright-rgb));box-shadow:0 1px 2px rgb(0 0 0/.18)}
.sb{flex:1;min-height:0;overflow-y:auto;margin-top:8px;scrollbar-width:thin}
.sec{padding:14px 18px;border-bottom:1px solid rgb(var(--hudby-border-rgb)/.55);border-bottom-color:rgb(var(--hudby-border-rgb)/.45)}.sec:last-child{border:0}
.lab{display:flex;justify-content:space-between;align-items:baseline;font-size:12px;font-weight:560;color:rgb(var(--hudby-muted-rgb));margin-bottom:9px}.lab b{color:rgb(var(--hudby-accent-bright-rgb));font-weight:650;font-variant-numeric:tabular-nums}.lab span{font-weight:500;opacity:.85}
.fld{display:flex;align-items:center;gap:10px;width:100%;height:40px;padding:0 12px;border:1px solid rgb(var(--hudby-border-rgb));border-radius:10px;background:rgb(var(--hudby-surface-2-rgb)/.55);font-weight:540;color:rgb(var(--hudby-text-bright-rgb));transition:.14s}.fld:hover,.fld.open{border-color:rgb(var(--hudby-accent-rgb)/.5);background:rgb(var(--hudby-surface-2-rgb))}.fld .t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}.fld>svg:last-child{color:rgb(var(--hudby-muted-rgb))}
.fld.mc{height:auto;padding:10px 12px}.mc .pt b{font-size:13.5px}
.av{display:inline-grid;aspect-ratio:1;min-width:0;place-items:center;border-radius:50%;color:#fff;font-weight:700;flex:0 0 auto}
.pt{flex:1;min-width:0;display:block}.pt b{display:block;font-size:13px;color:rgb(var(--hudby-text-bright-rgb));font-weight:580;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pt small{display:block;font-size:12px;color:rgb(var(--hudby-muted-rgb));overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:450}
.pr{display:flex;flex-direction:column;align-items:flex-end;gap:3px;font-size:12px;font-weight:620;color:rgb(var(--hudby-text-bright-rgb));font-variant-numeric:tabular-nums;flex:0 0 auto}.pr em{font-style:normal;font-size:10.5px;padding:1px 7px;border-radius:99px;background:rgb(var(--hudby-accent-rgb)/.16);color:rgb(var(--hudby-accent-bright-rgb));font-weight:650}
.seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:2px;padding:3px;background:rgb(var(--hudby-surface-2-rgb));border:1px solid rgb(var(--hudby-border-rgb));border-radius:10px}.seg button{height:32px;border-radius:7px;color:rgb(var(--hudby-muted-rgb));font-weight:600;text-align:center;font-size:12.5px;transition:.14s}.seg button:hover{color:rgb(var(--hudby-text-rgb))}.seg button.on{background:rgb(var(--hudby-surface-rgb));color:rgb(var(--hudby-text-bright-rgb));box-shadow:0 1px 2px rgb(0 0 0/.22),inset 0 0 0 1px rgb(var(--hudby-accent-rgb)/.3)}
.hint{margin-top:7px;font-size:12px;color:rgb(var(--hudby-muted-rgb));line-height:1.45}
.rg{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}.rt{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:7px;height:62px;padding:0 0 8px;border-radius:10px;border:1px solid rgb(var(--hudby-border-rgb));font-size:11px;color:rgb(var(--hudby-muted-rgb));font-weight:600;transition:.14s}.rt i{display:block;border:1.6px solid currentColor;border-radius:3px}.rt:hover{border-color:rgb(var(--hudby-accent-rgb)/.5);color:rgb(var(--hudby-text-rgb))}.rt.on{border-color:rgb(var(--hudby-accent-rgb)/.65);background:rgb(var(--hudby-accent-rgb)/.11);color:rgb(var(--hudby-text-bright-rgb))}
.pills{display:flex;gap:6px;flex-wrap:wrap}.pill{height:30px;padding:0 12px;border-radius:99px;border:1px solid rgb(var(--hudby-border-rgb));font-size:12.5px;font-weight:580;color:rgb(var(--hudby-muted-rgb));transition:.14s}.pill:hover{color:rgb(var(--hudby-text-bright-rgb));border-color:rgb(var(--hudby-accent-rgb)/.5)}.pill.on{border-color:rgb(var(--hudby-accent-rgb)/.55);background:rgb(var(--hudby-accent-rgb)/.11);color:rgb(var(--hudby-text-bright-rgb))}
input[type=range]{width:100%;accent-color:rgb(var(--hudby-accent-rgb));height:20px;margin:0}.rngl{display:flex;justify-content:space-between;font-size:11.5px;color:rgb(var(--hudby-muted-rgb));margin-top:2px}
.sw{display:flex;justify-content:space-between;align-items:center;gap:14px}.sw b{display:block;font-size:13px;font-weight:600;color:rgb(var(--hudby-text-bright-rgb))}.sw small{font-size:12px;color:rgb(var(--hudby-muted-rgb))}
.tg{width:40px;height:23px;border-radius:99px;background:rgb(var(--hudby-surface-3-rgb));border:1px solid rgb(var(--hudby-border-rgb));position:relative;flex:0 0 40px;transition:.18s}.tg::after{content:"";position:absolute;top:2px;left:2px;width:17px;height:17px;border-radius:50%;background:#fff;transition:.18s;box-shadow:0 1px 3px rgb(0 0 0/.4)}.tg.on{background:rgb(var(--hudby-accent-rgb));border-color:rgb(var(--hudby-accent-rgb))}.tg.on::after{left:19px}
.fi{width:100%;border:1px solid rgb(var(--hudby-border-rgb));border-radius:10px;background:rgb(var(--hudby-surface-2-rgb)/.55);padding:9px 12px;font-size:13px;outline:0;color:rgb(var(--hudby-text-bright-rgb));resize:vertical}.fi:focus{border-color:rgb(var(--hudby-accent-rgb)/.55);box-shadow:0 0 0 3px rgb(var(--hudby-accent-rgb)/.12)}
details.adv{border-top:1px solid rgb(var(--hudby-border-rgb)/.55)}details.adv>summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;padding:14px 18px;font-weight:600;color:rgb(var(--hudby-text-rgb))}details.adv>summary::-webkit-details-marker{display:none}details.adv[open]>summary svg{transform:rotate(180deg)}details.adv>summary svg{color:rgb(var(--hudby-muted-rgb));transition:.18s}details.adv .sec{border-bottom:0;padding-top:6px}
.hg{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:14px 18px}.hg button{aspect-ratio:1;border-radius:10px;border:2px solid transparent;position:relative;overflow:hidden;background-size:cover;background-position:center}.hg button:hover{border-color:rgb(var(--hudby-accent-rgb)/.8)}.hg b{position:absolute;left:5px;bottom:5px;font-size:10px;padding:1px 7px;border-radius:99px;background:rgb(0 0 0/.65);color:#fff}
.lh{padding:14px 18px 0;display:flex;justify-content:space-between;font-size:12px;color:rgb(var(--hudby-muted-rgb))}.lh b{color:rgb(var(--hudby-text-bright-rgb));font-weight:620}
.note{padding:11px 18px;border-top:1px solid rgb(var(--hudby-border-rgb)/.7);font-size:12px;color:rgb(var(--hudby-muted-rgb));display:flex;gap:8px;align-items:center;flex:0 0 auto}
.empty2{padding:36px 22px;text-align:center;color:rgb(var(--hudby-muted-rgb))}.empty2 b{display:block;color:rgb(var(--hudby-text-bright-rgb));font-size:14px;margin-bottom:4px}
/* popovers */
#pops .pop{position:fixed;z-index:80;overflow:auto;background:rgb(var(--hudby-surface-rgb));border:1px solid rgb(var(--hudby-border-rgb));border-radius:14px;box-shadow:var(--hudby-shadow-popover,0 24px 60px -20px rgb(0 0 0/.7));padding:6px;animation:pp .12s ease-out}@keyframes pp{from{opacity:0;transform:translateY(-4px)}}
.pop .ps{position:sticky;top:-6px;margin:-6px -6px 4px;padding:8px;background:rgb(var(--hudby-surface-rgb));z-index:2;border-bottom:1px solid rgb(var(--hudby-border-rgb)/.7)}.pop .ps div{display:flex;gap:8px;align-items:center;height:36px;padding:0 10px;border:1px solid rgb(var(--hudby-border-rgb));border-radius:9px;background:rgb(var(--hudby-surface-2-rgb)/.6);color:rgb(var(--hudby-muted-rgb))}.pop .ps input{flex:1;min-width:0;border:0;outline:0;background:none;color:rgb(var(--hudby-text-bright-rgb));font-size:13px}
.pop h4{margin:8px 10px 6px;font-size:12px;font-weight:600;color:rgb(var(--hudby-muted-rgb))}
.pi{display:flex;align-items:center;gap:11px;width:100%;padding:8px 10px;border-radius:9px;border:1px solid transparent}.pi:hover{background:rgb(var(--hudby-surface-2-rgb))}.pi:focus-visible{outline:2px solid rgb(var(--hudby-accent-rgb)/.7);outline-offset:-2px}.pi.on{background:rgb(var(--hudby-accent-rgb)/.12);border-color:rgb(var(--hudby-accent-rgb)/.35)}.chk{color:rgb(var(--hudby-accent-bright-rgb))}
.vav{width:32px;height:32px;border-radius:50%;flex:0 0 32px;display:block;background-size:cover;background-position:center}.pv{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:rgb(var(--hudby-accent-rgb)/.14);color:rgb(var(--hudby-accent-bright-rgb))}.pv:hover{background:rgb(var(--hudby-accent-rgb)/.3)}
/* stage content */

.exh{font-size:12px;font-weight:600;color:rgb(var(--hudby-muted-rgb));margin:18px 0 8px}
.exl{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.exr{display:flex;align-items:center;gap:12px;padding:8px;border:1px solid rgb(var(--hudby-border-rgb));border-radius:10px;background:rgb(var(--hudby-surface-rgb));text-align:left;transition:.14s}.exr:hover{border-color:rgb(var(--hudby-accent-rgb)/.6);background:rgb(var(--hudby-surface-2-rgb))}.exr i{width:46px;height:46px;border-radius:9px;flex:0 0 46px;background-size:cover;background-position:center}.exr span{font-size:12.5px;line-height:1.4;color:rgb(var(--hudby-text-rgb));display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.exl.col{grid-template-columns:1fr}.exl.col .exr{padding:12px 14px}.exl.col .exr span{font-size:13px;-webkit-line-clamp:3}
.drop{width:100%;min-height:240px;border:1.5px dashed rgb(var(--hudby-border-rgb));border-radius:16px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:rgb(var(--hudby-muted-rgb));text-align:center;padding:24px;transition:.16s;cursor:pointer;background:none;border-color:rgb(var(--hudby-border-rgb)/.9)}.drop:hover,.drop.dz{border-color:rgb(var(--hudby-accent-rgb)/.75);background:rgb(var(--hudby-accent-rgb)/.05);color:rgb(var(--hudby-text-rgb))}.drop .big-ic{width:48px;height:48px;border-radius:14px;display:grid;place-items:center;background:rgb(var(--hudby-accent-rgb)/.13);color:rgb(var(--hudby-accent-bright-rgb));margin-bottom:6px}.drop b{font-size:15px;color:rgb(var(--hudby-text-bright-rgb));font-weight:620}.drop u{color:rgb(var(--hudby-accent-bright-rgb));text-decoration:none;font-weight:620}.drop small{font-size:12px}.sam{margin-top:6px;font-size:12.5px;color:rgb(var(--hudby-accent-bright-rgb));font-weight:620}.sam:hover{text-decoration:underline}
.gcard{border:1px solid rgb(var(--hudby-border-rgb));border-radius:14px;background:rgb(var(--hudby-surface-rgb));overflow:hidden;flex:0 0 auto}.gcard.fresh{animation:fd2 .32s ease both}@keyframes fd{from{opacity:0;transform:translateY(8px)}}
.gmed{padding:12px 12px 0}.gb{padding:12px 14px 14px;display:flex;flex-direction:column;gap:10px}
.gh{display:flex;align-items:center;gap:10px}.gh .gm{flex:1;min-width:0}.gh b{display:block;font-size:13px;color:rgb(var(--hudby-text-bright-rgb));font-weight:590}.gh small{display:block;font-size:12px;color:rgb(var(--hudby-muted-rgb));overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gp{font-size:13px;line-height:1.55;color:rgb(var(--hudby-text-rgb));display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.gf{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.gf .sp{flex:1}.ab{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 10px;border-radius:8px;border:1px solid rgb(var(--hudby-border-rgb));font-size:12.5px;font-weight:580;color:rgb(var(--hudby-text-rgb))}.ab:hover{border-color:rgb(var(--hudby-accent-rgb)/.6);background:rgb(var(--hudby-accent-rgb)/.07)}.ab.ic{width:30px;padding:0;justify-content:center;color:rgb(var(--hudby-muted-rgb))}.ab.ic:hover{color:rgb(var(--hudby-danger-rgb));border-color:rgb(var(--hudby-danger-rgb)/.6);background:none}
.exp{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:rgb(var(--hudby-muted-rgb))}.exp b{color:rgb(var(--hudby-text-rgb));font-weight:600;font-variant-numeric:tabular-nums}
.mg{display:grid;gap:8px}.tile{position:relative;border-radius:10px;overflow:hidden;background-size:cover;background-position:center;border:1px solid rgb(var(--hudby-border-rgb)/.6)}.tile::after{content:"";position:absolute;inset:0;background:radial-gradient(120% 90% at 50% 40%,transparent 60%,rgb(0 0 0/.2))}
.tile .ov{position:absolute;inset:auto 0 0 0;display:flex;gap:6px;justify-content:flex-end;padding:10px;opacity:0;transition:.16s;z-index:2;background:linear-gradient(transparent,rgb(0 0 0/.55))}.tile:hover .ov,.tile:focus-within .ov{opacity:1}.ov button{height:28px;padding:0 10px;border-radius:7px;background:rgb(0 0 0/.55);backdrop-filter:blur(8px);color:#fff;font-size:12px;font-weight:580;display:inline-flex;align-items:center;gap:6px;border:1px solid rgb(255 255 255/.18)}
.bdg{position:absolute;top:8px;left:8px;z-index:2;padding:2px 9px;border-radius:99px;background:rgb(0 0 0/.55);backdrop-filter:blur(8px);color:#fff;font-size:11px;font-weight:600;border:1px solid rgb(255 255 255/.16)}
.pbn{position:absolute;inset:0;z-index:3;display:grid;place-items:center}.pbn span{width:56px;height:56px;border-radius:50%;background:rgb(0 0 0/.5);backdrop-filter:blur(8px);display:grid;place-items:center;color:#fff;border:1px solid rgb(255 255 255/.25);transition:.16s}.pbn:hover span{transform:scale(1.07);background:rgb(var(--hudby-accent-rgb)/.85)}
.vb{position:absolute;left:12px;right:12px;bottom:10px;z-index:3;display:flex;align-items:center;gap:10px;color:#fff;font-size:11.5px;font-variant-numeric:tabular-nums}.vb div{flex:1;height:4px;border-radius:9px;background:rgb(255 255 255/.3);overflow:hidden}.vb div i{display:block;height:100%;width:0;background:#fff}
.aud{display:flex;align-items:center;gap:14px;padding:4px 2px}.aud .pl{width:46px;height:46px;border-radius:50%;flex:0 0 46px;display:grid;place-items:center;color:#fff;background:linear-gradient(180deg,rgb(var(--hudby-accent-bright-rgb)),rgb(var(--hudby-accent-rgb)));box-shadow:0 8px 18px -10px rgb(var(--hudby-accent-rgb))}
.wv{position:relative;height:48px;display:flex;align-items:center;gap:2px;cursor:pointer}.wv i{flex:1;min-width:2px;border-radius:2px;background:rgb(var(--hudby-muted-rgb)/.4)}.wv i.p{background:rgb(var(--hudby-accent-rgb))}.wt{display:flex;justify-content:space-between;font-size:11.5px;color:rgb(var(--hudby-muted-rgb));margin-top:2px;font-variant-numeric:tabular-nums}
.tx{border:1px solid rgb(var(--hudby-border-rgb));border-radius:12px;background:rgb(var(--hudby-surface-2-rgb)/.4);padding:4px 16px;max-height:320px;overflow:auto}.tx p{display:grid;grid-template-columns:48px 1fr;gap:12px;padding:10px 0;border-bottom:1px solid rgb(var(--hudby-border-rgb)/.5);font-size:13.5px;line-height:1.6}.tx p:last-child{border:0}.tx time{font-size:12px;color:rgb(var(--hudby-muted-rgb));padding-top:2px}.tx b{color:rgb(var(--hudby-accent-bright-rgb));font-size:12px;display:block}
.shim{background:linear-gradient(100deg,rgb(var(--hudby-surface-2-rgb)) 30%,rgb(var(--hudby-surface-3-rgb)) 50%,rgb(var(--hudby-surface-2-rgb)) 70%);background-size:300% 100%;animation:sh 1.4s infinite linear}@keyframes sh{to{background-position:-300% 0}}
.prg{height:4px;border-radius:9px;background:rgb(var(--hudby-surface-3-rgb));overflow:hidden}.prg i{display:block;height:100%;width:0;background:rgb(var(--hudby-accent-rgb));transition:width .3s}.cx{height:30px;padding:0 12px;border:1px solid rgb(var(--hudby-border-rgb));border-radius:8px;font-size:12.5px;font-weight:580;color:rgb(var(--hudby-muted-rgb))}.cx:hover{color:rgb(var(--hudby-danger-rgb));border-color:rgb(var(--hudby-danger-rgb)/.6)}
.toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:99;padding:10px 16px;border-radius:10px;background:rgb(var(--hudby-text-bright-rgb));color:rgb(var(--hudby-bg-rgb));font-weight:600;font-size:13px;box-shadow:0 20px 40px -10px rgb(0 0 0/.5);animation:fd .25s}
.scrim{display:none}
@media (max-width:1240px){.body{grid-template-columns:minmax(0,1fr) 330px;grid-template-rows:auto minmax(0,1fr)}.tools{grid-column:1/-1}.tl{display:flex;gap:6px;padding:8px 10px;overflow-x:auto;overflow-y:hidden}.tgh{display:none}.ti{width:auto;flex:0 0 auto;white-space:nowrap;border:1px solid rgb(var(--hudby-border-rgb));min-height:36px;padding:3px 12px 3px 6px}.tools{flex-direction:row;align-items:center}.tools .srch{width:210px;margin:8px 0 8px 10px;flex:0 0 auto}.ti.on{border-color:rgb(var(--hudby-accent-rgb)/.6)}}
@media (max-width:900px){.studio{height:auto;min-height:100vh;padding:14px 12px}.body{display:flex;flex-direction:column}.card{overflow:visible}.stage{overflow:visible}.sb{overflow:visible}.live,.sub{display:none}.canvas{order:2}.side{order:3}.tools .srch{display:none}.exl{grid-template-columns:1fr}.composer{position:sticky;bottom:0;z-index:10;background:rgb(var(--hudby-surface-rgb));border-radius:0 0 16px 16px;padding:10px 16px 16px}.crow{flex-wrap:wrap}.sum{flex-basis:100%;order:3}.gen{flex:1;justify-content:space-between}#pops .pop{left:8px!important;right:8px!important;width:auto!important;top:auto!important;bottom:8px!important;max-height:70vh!important}.scrim.on{display:block;position:fixed;inset:0;z-index:70;background:rgb(0 0 0/.55)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}

.stage #feed{margin-top:auto}
.composer{flex:0 0 auto;padding:10px 16px 16px;border-top:1px solid rgb(var(--hudby-border-rgb)/.8);background:rgb(var(--hudby-surface-rgb))}
.chead .hic{width:36px;height:36px;border-radius:10px;display:grid;place-items:center;background:rgb(var(--hudby-accent-rgb)/.13);color:rgb(var(--hudby-accent-bright-rgb));flex:0 0 38px;flex-basis:36px}
.chead .ab[hidden]{display:none}
.banner{position:relative;height:124px;border-radius:14px;overflow:hidden;background-size:cover;background-position:center;border:1px solid rgb(var(--hudby-border-rgb)/.7);flex:0 0 auto}.banner::before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgb(0 0 0/.62) 0%,rgb(0 0 0/.22) 55%,transparent),linear-gradient(transparent 40%,rgb(0 0 0/.4))}.eyebrow{display:block;font-size:11.5px;font-weight:600;color:rgb(255 255 255/.7);margin-bottom:2px}
.bn{position:absolute;inset:0;display:flex;align-items:flex-end;gap:14px;padding:18px 22px}.bn-ic{width:40px;height:40px;border-radius:11px;display:grid;place-items:center;background:rgb(255 255 255/.14);border:1px solid rgb(255 255 255/.25);backdrop-filter:blur(10px);color:#fff;flex:0 0 46px;flex-basis:40px}.bn h3{color:#fff;font-size:21px;font-weight:630;letter-spacing:-.025em;line-height:1.15}.bn p{color:rgb(255 255 255/.8);font-size:13px;margin-top:2px;max-width:520px}
.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:0;flex:0 0 auto;border-bottom:1px solid rgb(var(--hudby-border-rgb)/.8);background:rgb(var(--hudby-surface-2-rgb)/.3)}.stp1{display:flex;gap:9px;padding:9px 16px;border:0;border-radius:0;background:none;align-items:center;position:relative;text-align:left;border-left:1px solid rgb(var(--hudby-border-rgb)/.6);transition:background .16s}.stn{width:20px;height:20px;border-radius:50%;display:grid;place-items:center;background:rgb(var(--hudby-surface-3-rgb));color:rgb(var(--hudby-muted-rgb));font-weight:650;font-size:11px;flex:0 0 20px;transition:.2s}.stp1 b{display:block;font-size:12.5px;color:rgb(var(--hudby-muted-rgb));font-weight:560;line-height:1.3;transition:.16s}.stp1 small{display:block;font-size:12px;color:rgb(var(--hudby-muted-rgb));margin-top:2px;line-height:1.4}
.exh{font-size:12px;font-weight:600;color:rgb(var(--hudby-muted-rgb));margin:2px 0 -8px}
.tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.gt{position:relative;border-radius:14px;overflow:hidden;background-size:cover;background-position:center;border:1px solid rgb(var(--hudby-border-rgb)/.7);display:block;text-align:left;transition:.2s}.gt:hover{transform:none;border-color:rgb(var(--hudby-accent-rgb)/.7);box-shadow:none}
.gt::after{content:"";position:absolute;inset:0;background:linear-gradient(transparent 38%,rgb(0 0 0/.82))}.gt .cap{position:absolute;left:12px;right:12px;bottom:12px;z-index:2;color:#fff;font-size:12.5px;font-weight:560;line-height:1.4;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;transition:.18s}
.gt .use{position:absolute;top:10px;right:10px;z-index:2;padding:4px 10px;border-radius:99px;background:rgb(var(--hudby-accent-rgb));color:#fff;font-size:11px;font-weight:650;opacity:0;transform:translateY(-4px);transition:.18s}.gt:hover .use,.gt:focus-visible .use{opacity:1;transform:none}.gp2{position:absolute;top:10px;left:10px;z-index:2;width:30px;height:30px;border-radius:50%;background:rgb(0 0 0/.5);backdrop-filter:blur(6px);display:grid;place-items:center;color:#fff;border:1px solid rgb(255 255 255/.25)}
.vg{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.vc{display:flex;align-items:center;gap:12px;padding:10px 12px;border:1px solid rgb(var(--hudby-border-rgb));border-radius:12px;background:rgb(var(--hudby-surface-rgb)/.85);transition:.14s;text-align:left}.vc:hover{border-color:rgb(var(--hudby-accent-rgb)/.6)}.vc.on{border-color:rgb(var(--hudby-accent-rgb)/.7);background:rgb(var(--hudby-accent-rgb)/.09);box-shadow:none}.vc .vav{width:38px;height:38px;flex:0 0 38px}
.pre{display:flex;gap:6px;align-items:center;overflow-x:auto;padding:0 2px 10px;scrollbar-width:none}.pre:empty{display:none}.pre::-webkit-scrollbar{display:none}.prel{font-size:12px;font-weight:600;color:rgb(var(--hudby-muted-rgb));margin-right:4px;white-space:nowrap}
.pp{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 11px;border-radius:99px;border:1px solid rgb(var(--hudby-border-rgb));font-size:12.5px;font-weight:540;color:rgb(var(--hudby-text-rgb));white-space:nowrap;background:none;transition:.14s}.pp:hover{border-color:rgb(var(--hudby-muted-rgb)/.5);background:rgb(var(--hudby-surface-2-rgb));color:rgb(var(--hudby-text-bright-rgb))}.pp svg{color:rgb(var(--hudby-muted-rgb))}
.cbox.dz{border-color:rgb(var(--hudby-accent-rgb));box-shadow:0 0 0 3px rgb(var(--hudby-accent-rgb)/.2)}
.crow{align-items:center}.sc{cursor:default;transition:.14s}button.sc{cursor:pointer}button.sc:hover{border-color:rgb(var(--hudby-accent-rgb)/.7);color:rgb(var(--hudby-text-bright-rgb));background:rgb(var(--hudby-accent-rgb)/.1)}
.why{display:inline-flex;align-items:center;gap:7px}.ab.ghost{border-color:transparent;color:rgb(var(--hudby-muted-rgb))}.ab.ghost:hover{color:rgb(var(--hudby-accent-bright-rgb));border-color:rgb(var(--hudby-accent-rgb)/.5)}
.costbox{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 18px;border-top:1px solid rgb(var(--hudby-border-rgb)/.8);background:rgb(var(--hudby-surface-2-rgb)/.45);flex:0 0 auto}.costbox small{display:block;font-size:12px;color:rgb(var(--hudby-muted-rgb))}.costbox b{display:flex;align-items:center;gap:6px;font-size:18px;font-weight:610;letter-spacing:-.02em;color:rgb(var(--hudby-text-bright-rgb));font-variant-numeric:tabular-nums}.costbox b svg{color:rgb(var(--hudby-warning-rgb))}.costbox b em{font-style:normal;font-size:12px;font-weight:500;color:rgb(var(--hudby-muted-rgb));letter-spacing:0}.costbox>span{font-size:12px;color:rgb(var(--hudby-muted-rgb));text-align:right;max-width:150px;line-height:1.35}
.sec.pulse{animation:pulse 1.4s ease}@keyframes pulse{0%,100%{background:transparent}25%{background:rgb(var(--hudby-accent-rgb)/.16)}}
.stg{display:flex;gap:6px;flex-wrap:wrap}.sd{font-size:12px;color:rgb(var(--hudby-muted-rgb));padding:3px 10px;border-radius:99px;border:1px solid rgb(var(--hudby-border-rgb)/.8);transition:.2s}.sd.on{color:rgb(var(--hudby-text-bright-rgb));border-color:rgb(var(--hudby-accent-rgb)/.7);background:rgb(var(--hudby-accent-rgb)/.14)}.sd.done{color:rgb(var(--hudby-success-rgb));opacity:1;text-decoration:none;border-color:rgb(var(--hudby-success-rgb)/.35)}
@media (max-width:1240px){.tiles{grid-template-columns:repeat(2,1fr)}}
@media (max-width:900px){.banner{height:132px}.bn{padding:16px}.bn h3{font-size:20px}.vg{grid-template-columns:1fr}.costbox{border-top:1px solid rgb(var(--hudby-border-rgb))}}

@keyframes fd2{from{opacity:0;transform:translateY(4px)}}
.pre,.tools .tl{-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 28px),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 28px),transparent)}
@media (min-width:1241px){.tools .tl{-webkit-mask-image:none;mask-image:none}}

.steps .stp1:first-child{border-left:0}.stp1:hover{background:rgb(var(--hudby-surface-2-rgb)/.7)}.stt{min-width:0}
.stp1::after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:2px;background:transparent;transition:.2s}
.stp1.cur::after{background:rgb(var(--hudby-accent-rgb))}.stp1.cur{background:rgb(var(--hudby-accent-rgb)/.06)}.stp1.cur b{color:rgb(var(--hudby-text-bright-rgb))}.stp1.cur .stn{background:rgb(var(--hudby-accent-rgb));color:#fff}
.stp1.done .stn{background:rgb(var(--hudby-success-rgb)/.18);color:rgb(var(--hudby-success-rgb))}.stp1.done b{color:rgb(var(--hudby-text-rgb))}
.stp1.busy::after{background:rgb(var(--hudby-accent-rgb));animation:sl 1.2s ease-in-out infinite}.stp1.busy b{color:rgb(var(--hudby-text-bright-rgb))}.stp1.busy .stn{background:rgb(var(--hudby-accent-rgb)/.18)}
.spin{width:10px;height:10px;border-radius:50%;border:2px solid rgb(var(--hudby-accent-bright-rgb)/.35);border-top-color:rgb(var(--hudby-accent-bright-rgb));animation:rot .8s linear infinite}@keyframes rot{to{transform:rotate(360deg)}}@keyframes sl{0%,100%{opacity:.35}50%{opacity:1}}
@media (max-width:1240px){.stp1{padding:8px 12px;gap:8px}}
@media (max-width:900px){.stp1{padding:8px 8px;gap:6px}.stp1 b{font-size:12px}}
.sd.done::before{content:'✓';margin-right:5px;font-weight:700}
</style></head><body><!--
  HUDBY STUDIO TEMPLATE — design reference for the coding agent
  Scope: page content only. App shell, nav, credits, theme toggle already exist in AppShell.
  Tokens: uses the repo's real --hudby-*-rgb variables; the :root block below is only for this standalone preview — delete it in the app.
  Theme: repo toggles the `.dark` class on <html> (ThemeProvider). This file honours .dark, [data-theme] and prefers-color-scheme.
  Regions (data-component) → suggested repo building blocks:
    page header + status chip ........ page header (existing)
    workspace tabs ................... components/ui/tabs
    tool list (left) ................. new <ToolList/> driven by lib/*Tools.js (videoStudioTools.js already has id/label/description/workspace)
    PromptBar ........................ new <PromptBar/>: reference slots + textarea + settings summary + Generate (price from existing estimate hooks)
    SettingsPanel .................... model field = components/hudby/ModelPicker; seg = ui/toggle-group; slider = ui/slider; switch = ui/switch; list fields = ui/select
    result cards ..................... new <ResultCard/> + components/hudby/TemporaryOutputNotice (24h countdown)
    Library / Advanced panel ......... components/ui/tabs + existing history list
  Options shown per model (duration, resolution, ratio, audio) must come from each model's capabilities / hudby_pricing_options, as the preview mimics with fix().
  All data here (models, prices, results) is SAMPLE DATA.
--><div id="app"></div><script>
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const IC={bolt:'<path d="M13 2 3 14h8l-1 8 10-12h-8z"/>',dl:'<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',x:'<path d="M6 6l12 12M18 6 6 18"/>',plus:'<path d="M12 5v14M5 12h14"/>',chev:'<path d="m6 9 6 6 6-6"/>',check:'<path d="m5 12 5 5 10-10"/>',search:'<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',play:'<path d="M7 4l13 8-13 8z" fill="currentColor"/>',pause:'<path d="M8 4v16M16 4v16" stroke-width="3"/>',
spark:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',pen:'<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',layers:'<path d="m12 2 10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5"/>',eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',music:'<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',text:'<path d="M4 7V5h16v2M12 5v14M9 19h6"/>',globe:'<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',cut:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',expand:'<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',up:'<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',img:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',film:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M7 5v14M17 5v14M2 12h20"/>',wave:'<path d="M2 10v3M6 6v11M10 3v18M14 8v7M18 5v13M22 10v3"/>',
chat:'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',code:'<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',bot:'<rect x="4" y="8" width="16" height="12" rx="2"/><path d="M12 8V4M9 14v1M15 14v1"/>',key:'<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l3 3"/>',plug:'<path d="M9 2v6M15 2v6M6 8h12v3a6 6 0 0 1-12 0zM12 17v5"/>',wallet:'<path d="M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7l12-4v4"/>',sliders:'<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',moon:'<path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/>',lang:'<path d="M5 8h8M9 4v4M7 20l5-12 5 12M8.5 16h7"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',cam:'<path d="M4 7h3l2-2h6l2 2h3v12H4z"/><circle cx="12" cy="13" r="3.5"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',link:'<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>'};
const I=(n,s=18)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]||''}</svg>`;
const hue=s=>[...String(s)].reduce((a,c)=>a+c.charCodeAt(0),0)*37%360;
const av=(p,s=24)=>`<span class="av" style="width:${s}px;height:${s}px;font-size:${Math.round(s*.45)}px;background:linear-gradient(145deg,hsl(${hue(p)} 70% 55%),hsl(${hue(p)+40} 65% 38%))">${p[0]}</span>`;
const toast=m=>{const t=document.createElement('div');t.className='toast';t.textContent=m;document.body.appendChild(t);setTimeout(()=>t.remove(),1800)};
const fmtT=s=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;

const PAL=[['#1b1b3a','#693668','#f5a65b','#2b2150','#432c6b','#140f2a'],['#0b1d3a','#1f5f8b','#ffd29d','#16406a','#0f2a4d','#081423'],['#2a1b3d','#c8456b','#ffb36b','#4a2150','#2b1236','#150a1d'],['#0d2b2b','#2f7f79','#f3e6b3','#17504f','#0e3636','#071a1a'],['#1a1033','#3d2f8f','#8fd3ff','#2a1f66','#1a1245','#0c0820'],['#2f1a14','#b8643a','#ffe3a3','#5a2a1c','#3a1a10','#1c0d08']];
const rnd=(n,i)=>{const x=Math.sin(n*127.1+i*311.7)*43758.5453;return x-Math.floor(x)};
const scene=(n)=>{n=Math.floor(n);const p=PAL[n%6],r=i=>rnd(n,i),sx=60+r(1)*280,sy=70+r(2)*70,rs=22+r(3)*26;
const ridge=(base,amp,f,ph,col,o=1)=>{let d=`M0 300`;for(let x=0;x<=400;x+=8)d+=`L${x} ${(base+amp*Math.sin(x/400*f*6.28+ph)+amp*.5*Math.sin(x/400*f*14+ph*2)).toFixed(1)}`;return `<path d="${d}L400 300Z" fill="${col}" opacity="${o}"/>`};
let stars='';if(n%3!==1)for(let i=0;i<28;i++)stars+=`<circle cx="${(r(10+i)*400).toFixed(0)}" cy="${(r(40+i)*130).toFixed(0)}" r="${(.4+r(70+i)*1).toFixed(1)}" fill="#fff" opacity="${(.3+r(90+i)*.6).toFixed(2)}"/>`;
let city='';if(n%4===2){for(let i=0;i<14;i++){const w=14+r(100+i)*22,h=40+r(120+i)*90;city+=`<rect x="${(i*30+r(140+i)*10).toFixed(0)}" y="${(300-h).toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}" fill="${p[5]}"/>`}}
const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p[0]}"/><stop offset="1" stop-color="${p[1]}"/></linearGradient><radialGradient id="s"><stop offset="0" stop-color="${p[2]}"/><stop offset="1" stop-color="${p[2]}" stop-opacity="0"/></radialGradient></defs><rect width="400" height="300" fill="url(#g)"/>${stars}<circle cx="${sx}" cy="${sy}" r="${rs*3}" fill="url(#s)" opacity=".55"/><circle cx="${sx}" cy="${sy}" r="${rs}" fill="${p[2]}"/>${ridge(185,16,1.3,r(4)*6,p[3],.9)}${ridge(215,20,1.7,r(5)*6,p[4])}${city}${ridge(255,14,2.1,r(6)*6,p[5])}</svg>`;
return `url('data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g,'%27')}')`};
const art=scene;

function Studio(C){
const w0=Object.keys(C.tools)[0];
const st={ws:w0,tid:C.tools[w0][0].id,q:'',tab:'set',opts:{...C.defaults},slots:{},prompt:'',feed:[],busy:null,play:null,pos:{},pop:null,popEl:null,mq:'',pickK:null,adv:false,showIntro:false};
const all=()=>Object.entries(C.tools).flatMap(([w,l])=>l.map(t=>({...t,w})));
const T=()=>all().find(t=>t.id===st.tid&&t.w===st.ws)||{...C.tools[st.ws][0],w:st.ws};
const MS=()=>C.models(st.ws,T());const M=()=>MS().find(m=>m.id===st.opts.model)||MS()[0];
const fix=()=>{if(!MS().some(m=>m.id===st.opts.model))st.opts.model=MS()[0].id;C.fix&&C.fix(st,M(),T())};fix();
const slotDef=k=>(T().slots||[]).find(s=>s.k===k);const money=n=>(+n).toFixed(2);const price=()=>C.price(st,T(),M());
const ready=()=>{const t=T();if(st.busy)return{ok:0,why:'Generation in progress…'};const miss=(t.slots||[]).find(s=>s.req&&!st.slots[s.k]);if(miss)return{ok:0,why:`Add ${miss.label.toLowerCase()} to continue.`};if(!t.opt&&!st.prompt.trim())return{ok:0,why:t.why||(t.text?'Ask a question to continue.':C.why||'Describe what you want to continue.')};if(t.consent&&!st.opts.consent)return{ok:0,why:'Confirm permission to continue.'};return{ok:1}};
$('#app').innerHTML=`<div class="studio" data-component="${C.name}"><header class="top"><div class="ttl"><span class="tmark">${I(C.icon,22)}</span><div><h1>${C.title}</h1><p class="sub">${C.sub}</p></div></div><div class="live" title="Models and prices are read live from OpenRouter"><span class="dot"></span><span id="mc"></span></div></header>
<div class="body"><nav class="card tools" aria-label="Tools"><label class="srch">${I('search',15)}<input id="tq" placeholder="Search ${all().length} tools…" aria-label="Search tools"></label><div class="tl" id="tl"></div></nav>
<section class="card canvas" data-component="Canvas"><div class="chead" id="ch"></div><div class="steps" id="steps" role="list" aria-label="Steps"></div><div class="stage" id="stage"><div id="intro"></div><div id="feed" aria-live="polite"></div></div><div class="composer" id="cbot"></div></section>
<aside class="card side" data-component="SettingsPanel"><div class="tabs" role="tablist"><button role="tab" data-act="tab" data-v="set">Settings</button><button role="tab" data-act="tab" data-v="lib">Library</button></div><div class="sb" id="sb"></div><div class="costbox" id="cost"></div><div class="note">${I('clock',14)}Outputs are kept privately for 24 hours, then deleted.</div></aside></div></div><div id="pops"></div><input type="file" id="fi" hidden><div class="scrim" id="scrim"></div>`;
const fi=$('#fi');
function rTools(){const q=st.q.trim().toLowerCase();let h='';
if(q){const l=all().filter(t=>(t.label+' '+t.desc).toLowerCase().includes(q));h=l.map(tI).join('')||'<div class="none">No tools match.</div>'}
else h=Object.entries(C.tools).map(([w,l])=>`<div class="tgh"><span>${w}</span><span>${l.length}</span></div>${l.map(t=>tI({...t,w})).join('')}`).join('');$('#tl').innerHTML=h}
const tI=t=>`<button class="ti ${t.id===st.tid&&t.w===st.ws?'on':''}" data-act="tool" data-id="${t.id}" data-w="${t.w}" aria-pressed="${t.id===st.tid&&t.w===st.ws}"><span class="ic">${I(t.ic,15)}</span><span class="n">${t.label}</span>${t.tag?`<em>${t.tag}</em>`:''}</button>`;
function rHead(){const t=T();$('#mc').textContent=`${MS().length} models live · OpenRouter`;const need=(t.slots||[]).filter(s=>s.req).map(s=>s.label.toLowerCase());$('#ch').innerHTML=`<span class="hic">${I(t.ic,18)}</span><div><h2>${t.label}</h2><p>${t.desc}</p></div><span class="sp"></span>${need.length?`<span class="need">${I('up',13)}Needs ${need.join(' + ')}</span>`:''}<button class="ab" id="xbtn" data-act="introtoggle" aria-pressed="${st.showIntro}" ${st.feed.length?'':'hidden'}>${I('spark',14)}Tool guide</button>`}
const esc=s=>String(s).replace(/</g,'&lt;');const toBottom=()=>{const s=$('#stage');if(!s||!s.scrollTo)return;const l=$('#feed').lastElementChild;const top=l&&l.offsetHeight>s.clientHeight-32?l.offsetTop-12:s.scrollHeight;s.scrollTo({top,behavior:'smooth'})};
const prevH=(v,s)=>v.sample?'':v.kind==='image'&&v.url?`<img src="${v.url}" alt="">`:v.kind==='video'&&v.url?`<video src="${v.url}#t=0.1" muted preload="metadata"></video>`:I(s.ic,20);
function slotsH(){const t=T();return t.slots?.length?`<div class="slots">${t.slots.map(s=>{const v=st.slots[s.k];return `<button class="slot ${v?'has':''}" data-act="slot" data-k="${s.k}" aria-label="${v?s.label+' attached':'Add '+s.label}" style="${v&&v.sample?`background-image:${scene(v.seed)}`:''}">${v?`${prevH(v,s)}<span class="nm">${v.name}</span><span class="sx" role="button" tabindex="0" aria-label="Remove ${s.label}" data-act="slotx" data-k="${s.k}">${I('x',11)}</span>`:`${I(s.ic||'plus',17)}<span>${s.label}</span><i class="${s.req?'rq':''}">${s.req?'required':'optional'}</i>`}</button>`}).join('')}</div>`:''}
function growTA(){const p=$('#pr');if(!p)return;p.style.height='auto';p.style.height=Math.min(p.scrollHeight,C.maxH||240)+'px'}
function rPre(){const t=T(),l=C.presets?C.presets(st,t):[];const el=$('#pre');if(!el)return;el.innerHTML=l.length?`<span class="prel">${t.text?'Try asking':'Quick add'}</span>${l.map(v=>`<button class="pp" data-act="preset" data-v="${esc(v)}">${t.text?'':I('plus',12)}${esc(v)}</button>`).join('')}`:''}
function addText(v,replace){const p=$('#pr');st.prompt=replace||!st.prompt.trim()?v:st.prompt.replace(/[\s,]+$/,'')+(C.joiner===undefined?', ':C.joiner)+v;p.value=st.prompt;growTA();uGen();p.focus()}
function rComp(){const t=T();
$('#cbot').innerHTML=`<div class="pre" id="pre"></div><div class="cbox" data-component="PromptBar">${slotsH()}<textarea class="pr" id="pr" rows="${t.rows||C.rows||2}" placeholder="${t.ph}" maxlength="${C.max||4000}" aria-label="Prompt">${esc(st.prompt)}</textarea>${t.consent?`<label class="cons"><input type="checkbox" data-act="consent" ${st.opts.consent?'checked':''}>${t.consent}</label>`:''}<div class="crow"><div class="sum" id="sum"></div><span class="cnt" id="cn"></span>${C.enh&&!t.text?`<button class="ab ghost" data-act="enh" title="Add detail to your prompt">${I('spark',14)}Enhance</button>`:''}<button class="gen" id="gen" data-act="gen" title="Generate (⌘ + Enter)"></button></div></div>`;
rPre();const pr=$('#pr');pr.oninput=e=>{st.prompt=e.target.value;growTA();uGen()};pr.onkeydown=e=>{if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();gen()}};growTA();uGen()}
function uGen(){const r=ready(),g=$('#gen');if(!g)return;const t=T(),m=M();g.disabled=!r.ok;g.innerHTML=`${st.busy?'Generating…':t.btn||'Generate'}<span class="gc2">${I('bolt',13)}${money(price())}</span>`;
const s=C.summary?C.summary(st,t,m):[];$('#sum').innerHTML=r.ok?s.map(x=>{const [a,k]=Array.isArray(x)?x:[x,null];return k?`<button class="sc" data-act="focus" data-k="${k}" title="Change in settings">${a}</button>`:`<span class="sc">${a}</span>`}).join(''):`<span class="why" role="status">${I('info',13)}${r.why}</span>`;
$('#cn').textContent=C.counter?C.counter(st):'';$('#cost').innerHTML=`<div><small>Estimated cost</small><b>${I('bolt',15)}${money(price())}<em>credits</em></b></div><span>${C.breakdown?C.breakdown(st,t,m):''}</span>`;rSteps()}
/* settings */
const flat=l=>l.flatMap(d=>d.t==='adv'?d.items:[d]);const defs=()=>C.settings(st,T(),M());const defFor=k=>flat(defs()).find(d=>d.k===k||(k==='model'&&d.t==='model'));
const val=d=>st.opts[d.k];
function ctl(d,m){const o=st.opts,lab=(x,r='')=>`<div class="lab">${x}${r}</div>`;
switch(d.t){
case 'model':return `<div class="sec" data-sec="${d.k||d.t}">${lab('Model',`<span>${MS().length} via OpenRouter</span>`)}<button class="fld mc ${st.pop==='model'?'open':''}" data-act="dd" data-k="model" aria-haspopup="listbox" aria-expanded="${st.pop==='model'}">${av(m.p,34)}<span class="pt"><b>${m.name}</b><small>${m.p} · ${m.sub}</small></span><span class="pr">${m.price?money(m.price)+(C.unit||''):'Free'}</span>${I('chev',15)}</button></div>`;
case 'list':case 'voice':{const cur=d.t==='voice'?o.voice:o[d.k];return `<div class="sec" data-sec="${d.k||d.t}">${lab(d.label)}<button class="fld ${st.pop===d.k?'open':''}" data-act="dd" data-k="${d.k}" aria-haspopup="listbox" aria-expanded="${st.pop===d.k}">${d.t==='voice'?`<i class="vav" style="background-image:${scene(VOICES.findIndex(v=>v[0]===cur)+2)}"></i>`:''}<span class="t">${d.t==='voice'?`${cur} <span style="color:rgb(var(--hudby-muted-rgb));font-weight:450">· ${VOICES.find(v=>v[0]===cur)[1]}</span>`:cur}</span>${I('chev',15)}</button></div>`}
case 'seg':return `<div class="sec" data-sec="${d.k||d.t}">${lab(d.label,d.r?`<b>${d.r(st)}</b>`:'')}<div class="seg" role="group" aria-label="${d.label}">${d.o.map(v=>`<button class="${String(o[d.k])===String(v)?'on':''}" aria-pressed="${String(o[d.k])===String(v)}" data-act="set" data-k="${d.k}" data-v="${v}" ${d.num?'data-n="1"':''} data-keep="1">${d.fmt?d.fmt(v):v}</button>`).join('')}</div>${d.h?`<p class="hint">${d.h}</p>`:''}</div>`;
case 'ratio':return `<div class="sec" data-sec="${d.k||d.t}">${lab(d.label,`<b>${o[d.k]}</b>`)}<div class="rg">${Object.entries(d.map).map(([k,[w,h]])=>`<button class="rt ${o[d.k]===k?'on':''}" aria-pressed="${o[d.k]===k}" data-act="set" data-k="${d.k}" data-v="${k}" data-keep="1"><i style="width:${Math.round(24*w)}px;height:${Math.round(24*h)}px"></i>${k}</button>`).join('')}</div></div>`;
case 'range':return `<div class="sec" data-sec="${d.k||d.t}">${lab(d.label,`<b id="rv">${d.fmt(o[d.k])}</b>`)}<input type="range" data-act="range" data-k="${d.k}" min="${d.min}" max="${d.max}" step="${d.step}" value="${o[d.k]}" aria-label="${d.label}"><div class="rngl"><span>${d.fmt(d.min)}</span><span>${d.fmt(d.max)}</span></div></div>`;
case 'pills':return `<div class="sec" data-sec="${d.k||d.t}">${lab(d.label)}<div class="pills">${d.o.map(v=>`<button class="pill ${o[d.k]===v?'on':''}" aria-pressed="${o[d.k]===v}" data-act="set" data-k="${d.k}" data-v="${v}" data-keep="1">${v}</button>`).join('')}</div>${d.h?`<p class="hint">${d.h}</p>`:''}</div>`;
case 'toggle':return `<div class="sec" data-sec="${d.k||d.t}"><div class="sw"><div><b>${d.label}</b>${d.h?`<small>${d.h}</small>`:''}</div><button class="tg ${o[d.k]?'on':''}" role="switch" aria-checked="${!!o[d.k]}" aria-label="${d.label}" data-act="tg" data-k="${d.k}"></button></div></div>`;
case 'text':return `<div class="sec" data-sec="${d.k||d.t}">${lab(d.label)}${d.rows?`<textarea class="fi" rows="${d.rows}" data-act="txt" data-k="${d.k}" placeholder="${d.ph||''}">${o[d.k]||''}</textarea>`:`<input class="fi" data-act="txt" data-k="${d.k}" placeholder="${d.ph||''}" value="${o[d.k]||''}">`}${d.h?`<p class="hint">${d.h}</p>`:''}</div>`;
case 'adv':return `<details class="adv" ${st.adv?'open':''}><summary>Advanced${I('chev',15)}</summary>${d.items.map(x=>ctl(x,m)).join('')}</details>`}return ''}
function rSide(){$$('.tabs button').forEach(b=>{b.classList.toggle('on',b.dataset.v===st.tab);b.setAttribute('aria-selected',b.dataset.v===st.tab)});
if(st.tab==='set'){$('#sb').innerHTML=defs().map(d=>ctl(d,M())).join('');return}
$('#sb').innerHTML=st.feed.length?`<div class="lh"><b>Your creations</b><span>${st.feed.length} · 24h</span></div><div class="hg">${st.feed.map(i=>`<button data-act="jump" data-id="${i.id}" title="${i.tool}" style="background-image:${C.thumb(i)}" aria-label="Open ${i.tool}">${i.badge?`<b>${i.badge}</b>`:''}</button>`).join('')}</div>`:`<div class="empty2"><b>Nothing here yet</b>Everything you create appears here for 24 hours.</div>`}
/* popovers */
const mList=l=>l.map(m=>`<button role="option" aria-selected="${st.opts.model===m.id}" class="pi ${st.opts.model===m.id?'on':''}" data-act="pick" data-k="model" data-v="${m.id}">${av(m.p,32)}<span class="pt"><b>${m.name}</b><small>${m.p} · ${m.sub}</small></span><span class="pr">${m.tag?`<em>${m.tag}</em>`:''}${m.price?money(m.price)+(C.unit||''):'Free'}</span></button>`).join('')||'<p class="none">No models match your search.</p>';
function popH(k){if(k==='model'){return `<div class="ps"><div>${I('search',15)}<input class="ms" placeholder="Search models or providers…" value="${st.mq}" aria-label="Search models"></div></div><h4>${MS().length} models via OpenRouter</h4><div id="ml">${mList(MS().filter(m=>(m.name+m.p+m.sub).toLowerCase().includes(st.mq.toLowerCase())))}</div>`}
const d=defFor(k);if(d.t==='voice')return `<h4>${VOICES.length} voices</h4>${VOICES.map(([n,x],i)=>`<button role="option" class="pi ${st.opts.voice===n?'on':''}" data-act="pick" data-k="voice" data-v="${n}"><i class="vav" style="background-image:${scene(i+2)}"></i><span class="pt"><b>${n}</b><small>${x}</small></span><span class="pv" role="button" aria-label="Preview ${n}" data-act="prev" data-v="${n}">${I('play',12)}</span></button>`).join('')}`;
return d.items.map(i=>{const v=i.v;return `<button role="option" aria-selected="${st.opts[k]===v}" class="pi ${st.opts[k]===v?'on':''}" data-act="pick" data-k="${k}" data-v="${v}"><span class="pt"><b>${v}</b>${i.d?`<small>${i.d}</small>`:''}</span>${st.opts[k]===v?`<span class="chk">${I('check',16)}</span>`:''}</button>`}).join('')}
function place(){const p=$('#pops .pop');if(!p||!st.popEl)return;const r=st.popEl.getBoundingClientRect(),vw=innerWidth,vh=innerHeight,wide=['model','voice'].includes(st.pop)?Math.max(r.width,380):Math.max(r.width,240),w=Math.min(wide,vw-16);p.style.width=w+'px';p.style.left=Math.min(Math.max(8,r.left),vw-w-8)+'px';const below=vh-r.bottom-14,above=r.top-14;if(below>=Math.min(300,p.scrollHeight)||below>=above){p.style.top=(r.bottom+6)+'px';p.style.bottom='auto';p.style.maxHeight=Math.max(160,below)+'px'}else{p.style.bottom=(vh-r.top+6)+'px';p.style.top='auto';p.style.maxHeight=Math.max(160,above)+'px'}}
function openPop(k,el){st.pop=k;st.popEl=el;st.mq='';$('#pops').innerHTML=`<div class="pop" role="listbox">${popH(k)}</div>`;$('#scrim').classList.add('on');place();rSide();st.popEl=$(`[data-act="dd"][data-k="${k}"]`);const f=$('.ms')||$('#pops .pi.on')||$('#pops .pi');f&&f.focus({preventScroll:true})}
function closePop(focus){const k=st.pop;st.pop=null;$('#pops').innerHTML='';$('#scrim').classList.remove('on');rSide();if(focus&&k)$(`[data-act="dd"][data-k="${k}"]`)?.focus()}
/* feed */
const left=e=>{const s=Math.max(0,Math.floor((e-Date.now())/1000)),h=Math.floor(s/3600),m=Math.floor(s%3600/60);return `${h}h ${String(m).padStart(2,'0')}m`};
const cardH=i=>`<div class="gmed" id="m${i.id}">${C.media(i,st)}</div><div class="gb"><div class="gh">${av(i.model.p,30)}<div class="gm"><b>${i.tool}</b><small>${i.model.name} · ${i.meta}</small></div><span class="exp">${i.text?`${I('info',13)}This session only`:`${I('clock',13)}<b class="expt" data-exp="${i.exp}">${left(i.exp)}</b> left`}</span></div>${i.prompt?`<p class="gp">${i.prompt.replace(/</g,'&lt;')}</p>`:''}<div class="gf">${i.text?`<button class="ab" data-act="msg" data-m="Copied to clipboard">${I('dl',14)}Copy</button>`:`<button class="ab" data-act="msg" data-m="Downloading…">${I('dl',14)}Download</button>`}${(C.acts||[]).map(a=>`<button class="ab" data-act="msg" data-m="${a} — demo only">${a}</button>`).join('')}<span class="sp"></span><button class="ab ic" data-act="rm" data-id="${i.id}" aria-label="Delete result" title="Delete">${I('x',14)}</button></div></div>`;
const busyH=b=>`<div class="gmed">${C.skel(b.snap)}</div><div class="gb"><div class="gh">${av(b.m.p,30)}<div class="gm"><b>${b.t.label}</b><small>${b.m.name} · ${C.eta}</small></div><button class="cx" data-act="cancel">Cancel</button></div><div class="prg" role="progressbar" aria-label="Generation progress"><i id="bar"></i></div><div class="stg">${C.stages.map((s,i)=>`<span class="sd ${i===0?'on':''}">${s}</span>`).join('')}</div></div>`;

function introH(){const t=T(),need=(t.slots||[]).find(s=>s.req&&!st.slots[s.k]),n=C.noun,an=n==='image'?'an image':'a '+n;
const banner=`<div class="banner" style="background-image:${scene(hue(t.id)%60+3)}"><div class="bn"><span class="bn-ic">${I(t.ic,22)}</span><div><span class="eyebrow">${T().w}</span><h3>${need?'Start with '+((l)=>(/^[aeiou]/i.test(l)?'an ':'a ')+l)(need.label.toLowerCase()):t.text?'Ready when you are':((C.heads&&C.heads[T().w])||C.hero)}</h3><p>${t.long||t.desc}</p></div></div></div>`;
const dz=need?`<div class="drop" data-act="slot" data-k="${need.k}" role="button" tabindex="0"><span class="big-ic">${I('up',22)}</span><b>${need.big||'Upload '+need.label.toLowerCase()}</b><span>Drag a file here or <u>browse</u></span><small>${need.hint} · up to ${need.mb} MB</small><span class="sam" role="button" tabindex="0" data-act="sample" data-k="${need.k}">or try a sample</span></div>`:'';
let ex='';if(t.text){ex=C.questions?`<div class="exh">Suggested questions</div><div class="exl col">${C.questions.map(q=>`<button class="exr" data-act="preset" data-v="${esc(q)}" data-replace="1"><span>${esc(q)}</span></button>`).join('')}</div>`:''}
else if(!(t.slots||[]).some(s=>s.req)){ex=C.gallery==='rows'?`<div class="exh">${C.exLabel||'Start from an example'}</div><div class="exl col">${C.examples.map((x,i)=>`<button class="exr" data-act="ex" data-i="${i}"><span>${x}</span></button>`).join('')}</div>`:`<div class="exh">${C.exLabel||'Start from an example'}</div><div class="tiles">${C.examples.map((x,i)=>`<button class="gt" style="aspect-ratio:${C.tileAR||'4/5'};background-image:${scene(i+4)}" data-act="ex" data-i="${i}">${C.play?`<span class="gp2">${I('play',15)}</span>`:''}<span class="cap">${x}</span><span class="use">Use this prompt</span></button>`).join('')}</div>`}
return banner+dz+(C.content&&!need?C.content(st,t):'')+ex}
function stepDefs(){const t=T(),need=(t.slots||[]).some(s=>s.req),n=C.noun,an=n==='image'?'an image':'a '+n;
const items=(C.steps&&C.steps(st,t))||(t.text?[['Upload'],['Ask'],['Get result']]:need?[['Upload'],['Describe'],['Generate']]:[['Describe'],['Choose settings'],['Generate']]);
return{items,kind:need||t.text?'need':'create'}}
const sig=(o,p,s)=>JSON.stringify([p,o,Object.keys(s)]);
function rSteps(){const {items,kind}=stepDefs(),t=T(),hasP=!!st.prompt.trim(),miss=(t.slots||[]).some(s=>s.req&&!st.slots[s.k]),r=ready(),busy=!!st.busy;let s;
if(!busy&&st.feed.length&&st.done===sig(st.opts,st.prompt,st.slots))s=['done','done','done'];
else if(kind==='create')s=[hasP?'done':'cur',hasP?'done':'up',busy?'busy':r.ok?'cur':'up'];
else s=[miss?'cur':'done',miss?'up':(hasP||t.opt)?'done':'cur',busy?'busy':r.ok?'cur':'up'];
$('#steps').innerHTML=items.map((x,i)=>`<button class="stp1 ${s[i]}" role="listitem" data-act="stepgo" data-i="${i}"${s[i]==='cur'?' aria-current="step"':''}><span class="stn">${s[i]==='done'?I('check',12):s[i]==='busy'?'<i class="spin"></i>':i+1}</span><span class="stt"><b>${x[0]}</b></span></button>`).join('')}
function rIntro(){const el=$('#intro');el.innerHTML=(!st.feed.length&&!st.busy)||st.showIntro?introH():''}
function rFeed(){rIntro();const f=$('#feed'),want=[...st.feed].reverse().map(i=>'g'+i.id);if(st.busy)want.push('busy');
[...f.children].forEach(c=>{if(!want.includes(c.id))c.remove()});
want.forEach((id,idx)=>{let el=document.getElementById(id);if(!el){el=document.createElement('article');el.id=id;el.className='gcard fresh';el.innerHTML=id==='busy'?busyH(st.busy):cardH(st.feed.find(x=>'g'+x.id===id))}if(f.children[idx]!==el)f.insertBefore(el,f.children[idx]||null)});
const xb=$('#xbtn');if(xb){xb.hidden=!st.feed.length;xb.setAttribute('aria-pressed',st.showIntro)}}
const updMedia=id=>{const i=st.feed.find(x=>x.id===id),m=document.getElementById('m'+id);if(i&&m)m.innerHTML=C.media(i,st)};
function gen(){const r=ready();if(!r.ok)return;const t=T(),m=M(),p=price(),id=Date.now(),snap={...st,opts:{...st.opts},slots:{...st.slots},prompt:st.prompt};
st.busy={id,t,m,snap};st.showIntro=false;rFeed();uGen();requestAnimationFrame(toBottom);let pg=0;st.busy.iv=setInterval(()=>{pg+=Math.random()*C.speed+C.speed/2;const b=$('#bar');if(b)b.style.width=Math.min(pg,100)+'%';const idx=Math.min(C.stages.length-1,Math.floor(pg/(100/C.stages.length)));$$('#busy .sd').forEach((x,i)=>{x.className='sd'+(i<idx?' done':i===idx?' on':'')});
if(pg>=100){clearInterval(st.busy.iv);const it=C.make(snap,t,m,id);Object.assign(it,{id,price:p,exp:Date.now()+864e5});st.busy=null;st.done=sig(snap.opts,snap.prompt,snap.slots);st.feed.unshift(it);rFeed();if(st.tab==='lib')rSide();uGen();requestAnimationFrame(toBottom)}},240)}
function tickPlay(){clearInterval(tickPlay.t);tickPlay.t=setInterval(()=>{if(!st.play)return;const it=st.feed.find(f=>f.id===st.play);if(!it){st.play=null;return}st.pos[it.id]=(st.pos[it.id]||0)+.1/it.dur;if(st.pos[it.id]>=1){st.pos[it.id]=0;const id=st.play;st.play=null;updMedia(id);return}const p=st.pos[it.id],g=document.getElementById('m'+it.id);if(!g)return;const w=g.querySelectorAll('.wv i');w.forEach((x,i)=>x.classList.toggle('p',i<p*w.length));const fl=g.querySelector('.vb div i');if(fl)fl.style.width=p*100+'%';const tm=g.querySelector('.ptm');if(tm)tm.textContent=fmtT(p*it.dur)},100)}
setInterval(()=>$$('.expt').forEach(e=>e.textContent=left(+e.dataset.exp)),30000);
function attach(k,f){const s=slotDef(k);if(!s||!f)return;const ext=(f.name.split('.').pop()||'').toLowerCase(),ok=f.type.startsWith(s.kind+'/')||(s.kind==='audio'&&['wav','mp3','flac','m4a','ogg','webm','aac'].includes(ext));if(!ok){toast(`Please choose ${s.kind==='image'?'an image':s.kind==='video'?'a video':'an audio'} file.`);return}if(f.size>s.mb*1048576){toast(`That file is over the ${s.mb} MB limit.`);return}if(st.slots[k]?.url)URL.revokeObjectURL(st.slots[k].url);st.slots[k]={name:f.name,url:URL.createObjectURL(f),kind:s.kind};rComp();rFeed();uGen()}
st.sample=k=>{const s=slotDef(k);st.slots[k]={sample:1,seed:Math.floor(Math.random()*40)+2,name:'sample.'+(s.kind==='image'?'jpg':s.kind==='video'?'mp4':'wav'),kind:s.kind};rComp();rFeed();uGen()};
fi.onchange=()=>{const f=fi.files[0];fi.value='';attach(st.pickK,f)};
document.addEventListener('dragover',e=>{const d=e.target.closest('.drop,.cbox,.slot');if(d){e.preventDefault();d.closest('.drop')?.classList.add('dz')}});
document.addEventListener('dragleave',e=>e.target.closest&&e.target.closest('.drop')?.classList.remove('dz'));
document.addEventListener('drop',e=>{const d=e.target.closest('.drop,.cbox,.slot');if(!d)return;e.preventDefault();$('.drop')?.classList.remove('dz');const k=d.dataset.k||(T().slots||[]).find(s=>!st.slots[s.k])?.k;if(k)attach(k,e.dataTransfer.files[0])});
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(st.pop&&!e.target.closest('#pops')&&!(b&&b.dataset.act==='dd'))closePop();if(!b)return;const a=b.dataset.act,k=b.dataset.k,v=b.dataset.v;
if(a==='tool'){st.ws=b.dataset.w;st.tid=b.dataset.id;st.slots={};st.q='';st.showIntro=false;$('#tq').value='';fix();rAll()}
else if(a==='tab'){st.tab=v;rSide()}
else if(a==='dd'){st.pop===k?closePop():openPop(k,b)}
else if(a==='pick'){st.opts[k]=v;if(k==='model')fix();closePop();rHead();rSide();uGen();rFeed()}
else if(a==='set'){st.opts[k]=b.dataset.n?+v:v;if(k==='model')fix();rSide();uGen();rFeed()}
else if(a==='tg'){st.opts[k]=!st.opts[k];rSide();uGen()}
else if(a==='focus'){st.tab='set';rSide();const el=$(`[data-sec="${k}"]`);if(el){el.scrollIntoView({block:'center',behavior:'smooth'});el.classList.add('pulse');setTimeout(()=>el.classList.remove('pulse'),1500)}}
else if(a==='preset'){addText(b.dataset.v,!!b.dataset.replace||T().text)}
else if(a==='enh'){if(!st.prompt.trim()){toast('Write a short prompt first');return}if(!st.prompt.includes(C.enh)){addText(C.enh);toast('Prompt enhanced')}}
else if(a==='stepgo'){const i=+b.dataset.i,t=T(),{kind}=stepDefs(),miss=(t.slots||[]).find(s=>s.req&&!st.slots[s.k]);
if(i===0){if(miss){st.pickK=miss.k;fi.accept=miss.acc;fi.click()}else $('#pr').focus()}
else if(i===1){if(kind==='create'){st.tab='set';rSide();const el=$('[data-sec="model"]');if(el){el.scrollIntoView({block:'center',behavior:'smooth'});el.classList.add('pulse');setTimeout(()=>el.classList.remove('pulse'),1500)}}else $('#pr').focus()}
else{const r=ready();r.ok?gen():toast(r.why)}}
else if(a==='introtoggle'){st.showIntro=!st.showIntro;rFeed();if(st.showIntro)$('#stage').scrollTo?.({top:0,behavior:'smooth'})}
else if(a==='slotx'){e.stopPropagation();if(st.slots[k]?.url)URL.revokeObjectURL(st.slots[k].url);delete st.slots[k];rComp();rFeed();uGen()}
else if(a==='slot'){if(!st.slots[k]){st.pickK=k;fi.accept=slotDef(k).acc;fi.click()}}
else if(a==='sample'){e.stopPropagation();st.sample(k)}
else if(a==='gen')gen();
else if(a==='cancel'){clearInterval(st.busy?.iv);st.busy=null;rFeed();uGen();toast('Generation cancelled')}
else if(a==='ex'){st.prompt=C.examples[+b.dataset.i];st.showIntro=false;rComp();rFeed();$('#pr').focus()}
else if(a==='rm'){st.feed=st.feed.filter(f=>f.id!==+b.dataset.id);document.getElementById('g'+b.dataset.id)?.remove();if(!st.feed.length&&!st.busy)rFeed();if(st.tab==='lib')rSide()}
else if(a==='jump'){const el=document.getElementById('g'+b.dataset.id);el?.scrollIntoView({block:'center',behavior:'smooth'});el?.animate([{boxShadow:'0 0 0 0 rgb(139 92 246/0)'},{boxShadow:'0 0 0 4px rgb(139 92 246/.55)'},{boxShadow:'0 0 0 0 rgb(139 92 246/0)'}],{duration:900})}
else if(a==='msg')toast(b.dataset.m);
else if(a==='play'){const id=+b.dataset.id,prev=st.play;st.play=st.play===id?null:id;[prev,id].filter(Boolean).forEach(updMedia);tickPlay()}
else if(a==='prev'){e.stopPropagation();toast('Previewing '+v)}
else if(a==='consent'){st.opts.consent=b.checked;uGen()}});
document.addEventListener('input',e=>{const t=e.target;if(t.classList.contains('ms')){st.mq=t.value;$('#ml').innerHTML=mList(MS().filter(m=>(m.name+m.p+m.sub).toLowerCase().includes(t.value.toLowerCase())))}
else if(t.dataset.act==='range'){st.opts[t.dataset.k]=+t.value;$('#rv').textContent=defFor(t.dataset.k).fmt(+t.value)}
else if(t.dataset.act==='txt')st.opts[t.dataset.k]=t.value;else if(t.id==='tq'){st.q=t.value;rTools()}});
document.addEventListener('toggle',e=>{if(e.target.matches&&e.target.matches('details.adv'))st.adv=e.target.open},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&st.pop){closePop(true);return}
if(st.pop&&(e.key==='ArrowDown'||e.key==='ArrowUp')){const it=$$('#pops .pi'),i=it.indexOf(document.activeElement);if(it.length){e.preventDefault();it[(i+(e.key==='ArrowDown'?1:-1)+it.length)%it.length].focus()}}
if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('[role=button][data-act]')){e.preventDefault();e.target.click()}});
addEventListener('resize',()=>{if(st.pop)closePop()});document.addEventListener('scroll',e=>{if(st.pop&&!(e.target.closest&&e.target.closest('#pops')))closePop()},true);
function rAll(){rTools();rHead();rComp();rFeed();rSide()}rAll();tickPlay();window.__st=st;return st}

function normSlots(tools,mbf){Object.values(tools).flat().forEach(t=>(t.slots||[]).forEach(s=>{const kind=s.ic==='film'?'video':s.ic==='wave'?'audio':'image';Object.assign(s,{kind,mb:mbf(t,kind),acc:kind==='audio'?'.wav,.mp3,.flac,.m4a,.ogg,.webm,.aac,audio/*':kind+'/*',hint:kind==='image'?'PNG, JPG or WebP':kind==='video'?'MP4, MOV or WebM':'WAV, MP3, FLAC, M4A, OGG, WebM or AAC'})}))}

const RAT={'16:9':[1.6,.9],'9:16':[.56,1],'1:1':[1,1],'4:3':[1.2,.9],'21:9':[2,.85],'3:4':[.75,1]};
const R=(k,l,ic,big)=>({k,label:l,ic,req:1,big});
const tools={Generate:[
{id:'text-to-video',label:'Text to Video',desc:'Create a new video from a written prompt.',ic:'film',ph:'Describe the scene, subject, camera movement and mood…',tag:'Popular'},
{id:'image-to-video',label:'Image to Video',desc:'Animate an image into a moving scene.',ic:'img',ph:'Describe how the image should come alive…',slots:[R('start','Start image','img','Upload an image to animate')]},
{id:'first-last-frame',label:'First / Last Frame',desc:'Guide a clip with a start and end frame.',ic:'layers',ph:'Describe the motion between the two frames…',slots:[R('start','First frame','img','Upload the first frame'),{k:'end',label:'Last frame',ic:'img'}]},
{id:'product-video',label:'Product Video',desc:'Polished showcase from product imagery.',ic:'layers',ph:'Describe the showcase style and creative direction…',slots:[R('prod','Product image','img','Upload your product image')]},
{id:'talking-photo',label:'Talking Photo',desc:'A speaking portrait from one image and a script.',ic:'user',ph:'Write the exact words the portrait should say…',slots:[R('face','Portrait','user','Upload a portrait')],consent:'I have permission to use this person’s likeness and voice.',btn:'Create talking photo'},
{id:'lip-sync',label:'Lip Sync',desc:'Animate a portrait to speak your script.',ic:'mic',ph:'Write the exact words to synchronize to the portrait…',slots:[R('face','Portrait','user','Upload a portrait')],consent:'I have permission to use this person’s likeness.',btn:'Create lip-sync video'},
{id:'video-presenter',label:'AI Presenter',desc:'Presenter-style video from portrait and script.',ic:'user',ph:'Write the presentation script…',slots:[R('face','Presenter portrait','user','Upload a presenter portrait')],consent:'I have permission to use this person’s likeness.',btn:'Create presenter video'}],
Edit:[
{id:'video-to-video',label:'Video to Video',desc:'Transform a clip, keep its core motion.',ic:'film',ph:'Describe the visual changes you want…',slots:[R('vid','Source video','film','Upload a video to transform')],btn:'Transform video'},
{id:'ai-video-editor',label:'AI Video Editor',desc:'Edit a clip with natural-language instructions.',ic:'cut',ph:'Describe the edits, changes or refinements…',slots:[R('vid','Source video','film','Upload a video to edit')],btn:'Edit video',tag:'New'},
{id:'video-effects',label:'Video Effects',desc:'Apply a visual effect or treatment.',ic:'spark',ph:'Describe the effect and how strongly it should appear…',slots:[R('vid','Source video','film','Upload a video')],btn:'Apply effects'},
{id:'style-transfer',label:'Style Transfer',desc:'Restyle a video while retaining motion.',ic:'spark',ph:'Describe the art direction, medium, palette and texture…',slots:[R('vid','Source video','film','Upload a video to restyle')],btn:'Transfer style'},
{id:'video-translation',label:'Translate Video',desc:'Translate spoken dialogue to another language.',ic:'globe',ph:'Optional pronunciation or terminology notes…',slots:[R('vid','Source video','film','Upload a video to translate')],opt:1,btn:'Translate video'},
{id:'video-dubbing',label:'AI Dubbing',desc:'Dub dialogue with natural timing.',ic:'mic',ph:'Optional voice or delivery notes…',slots:[R('vid','Source video','film','Upload a video to dub')],opt:1,btn:'Dub video'},
{id:'video-upscaling',label:'Video Upscaling',desc:'Increase resolution, preserve detail.',ic:'expand',ph:'Optional preservation or enhancement notes…',slots:[R('vid','Source video','film','Upload a video to upscale')],opt:1,btn:'Upscale video'},
{id:'video-extension',label:'Extend Video',desc:'Continue a completed video seamlessly.',ic:'plus',ph:'Describe what should happen next…',slots:[R('par','Previous video','film','Pick a previous video to extend')],btn:'Extend video'}],
Analyze:[
{id:'video-understanding',label:'Video Understanding',desc:'Ask about what is seen and heard.',ic:'eye',ph:'Ask something about the clip…',slots:[R('vid','Video','film','Upload a video to analyze')],text:1,btn:'Analyze'},
{id:'video-summarizer',label:'Video Summarizer',desc:'Key events and moments in a clip.',ic:'text',ph:'Optional focus…',slots:[R('vid','Video','film','Upload a video to summarize')],text:1,opt:1,btn:'Summarize'},
{id:'video-description',label:'Video Description',desc:'Detailed factual description.',ic:'text',ph:'Optional focus…',slots:[R('vid','Video','film','Upload a video to describe')],text:1,opt:1,btn:'Describe'},
{id:'scene-analyzer',label:'Scene Analyzer',desc:'Scenes, framing, camera and lighting.',ic:'cam',ph:'Optional focus…',slots:[R('vid','Video','film','Upload a video to analyze')],text:1,opt:1,btn:'Analyze scenes'}]};
const RS={'480p':.6,'720p':1,'768p':1,'1080p':1.6,'4K':3};
const VG=[{id:'google/veo-3.1',name:'Veo 3.1',p:'Google',sub:'Native audio · up to 1080p',price:.4,tag:'Best quality',durs:[4,6,8],res:['720p','1080p'],ratios:['16:9','9:16'],audio:1},{id:'openai/sora-2-pro',name:'Sora 2 Pro',p:'OpenAI',sub:'Cinematic · synced audio',price:.5,durs:[4,8,12],res:['720p','1080p'],ratios:['16:9','9:16'],audio:1},{id:'kwaivgi/kling-v2.5-turbo-pro',name:'Kling 2.5 Turbo Pro',p:'Kuaishou',sub:'Smooth motion · fast',price:.14,tag:'Fast',durs:[5,10],res:['720p','1080p'],ratios:['16:9','9:16','1:1']},{id:'bytedance/seedance-1-pro',name:'Seedance 1 Pro',p:'ByteDance',sub:'Multi-shot · up to 1080p',price:.12,durs:[5,10],res:['480p','720p','1080p'],ratios:['16:9','9:16','1:1','4:3','3:4','21:9']},{id:'minimax/hailuo-2.3',name:'Hailuo 2.3',p:'MiniMax',sub:'Expressive characters',price:.1,tag:'Cheapest',durs:[6,10],res:['768p','1080p'],ratios:['16:9']},{id:'alibaba/wan-2.5',name:'Wan 2.5',p:'Alibaba',sub:'Open weights · audio support',price:.1,durs:[5,10],res:['480p','720p','1080p'],ratios:['16:9','9:16','1:1'],audio:1}];
const VE=[{id:'runway/aleph',name:'Runway Aleph',p:'Runway',sub:'Edit & restyle video',price:.3,tag:'New'},{id:'google/veo-3.1-edit',name:'Veo 3.1 Edit',p:'Google',sub:'Instruction-based edits',price:.25},{id:'topaz/upscale',name:'Topaz Video AI',p:'Topaz',sub:'Upscale up to 4K',price:.08},{id:'heygen/avatar-iv',name:'Avatar IV',p:'HeyGen',sub:'Talking portraits',price:.2}];
const VA=[{id:'google/gemini-2.5-pro',name:'Gemini 2.5 Pro',p:'Google',sub:'Video + audio understanding',price:.05,tag:'Best quality'},{id:'google/gemini-2.5-flash',name:'Gemini 2.5 Flash',p:'Google',sub:'Fast video understanding',price:.01,tag:'Cheapest'}];
const AN=[['0:00','Opening wide shot of a coastal road at sunrise; camera glides forward.'],['0:06','A cyclist enters frame; warm backlight, lens flare.'],['0:14','Cut to close-up on the rider; ambient sea audio and soft synth.']];
normSlots(tools,(t,k)=>k==='video'?100:2);
function w3(s,t,m){const d=parseInt(s.opts.dur)||8;if(s.ws==='Edit')return m.price*6*(s.opts.factor==='4×'?2:1);return m.price*d*(RS[s.opts.res]||1)+(s.opts.audio?.4:0)}
const VQ=['Summarize the key events','What happens at the start?','List the objects and people','Describe the camera work'];
Studio({name:'VideoStudio',why:'Describe your scene to continue.',noun:'video',heads:{Generate:'Direct your first clip',Edit:'Transform existing footage',Analyze:'Understand any video'},tileAR:'16/10',play:true,enh:'smooth camera motion, cinematic lighting, natural physics',questions:VQ,presets:(s,t)=>t.text?VQ:s.ws==='Edit'?['Keep the motion','Change the mood','Add film grain','Make it slow motion','Warmer color grade']:['Slow dolly in','Orbit shot','Handheld','Drone flyover','Tilt up','Slow motion','Time-lapse','Close-up'],breakdown:(s,t,m)=>t.text?'Per analysis':s.ws==='Edit'?'Per request':`${parseInt(s.opts.dur)}s × ${m.price.toFixed(2)}/s${(RS[s.opts.res]||1)>1?' × '+RS[s.opts.res]:''}${s.opts.audio?' + audio':''}`,icon:'film',title:'Video Studio',sub:'Generate, edit, extend and understand video with the top OpenRouter video models.',tools,layout:'bottom',hero:'Direct your first clip',heroSub:'Describe the scene, camera and mood in the prompt bar — or start from an idea.',unit:'/s',
examples:['Drone glides over misty pine forest at sunrise','Macro ink swirling through water, slow motion','Cyberpunk night market, handheld, rain','Paper boat drifting down a gutter, dolly in','Skateboarder mid-air at golden hour, 120fps','Time-lapse of clouds over Mount Fuji'],
defaults:{dur:'8s',res:'1080p',ratio:'16:9',audio:true,cam:'Auto',neg:'',seed:'',loop:false,factor:'2×',lang:'Spanish'},acts:['Extend','Remix','Upscale'],stages:['Queued','Rendering frames','Adding audio','Finalizing'],speed:5,eta:'usually 1–3 min',counter:s=>s.prompt.length.toLocaleString()+' / 4,000',
models:(w)=>w==='Generate'?VG:w==='Edit'?VE:VA,
fix:(s,m,t)=>{if(!m.durs)return;const o=s.opts,d=parseInt(o.dur);if(!m.durs.includes(d))o.dur=(m.durs.find(x=>x>=8)||m.durs[m.durs.length-1])+'s';if(!m.res.includes(o.res))o.res=m.res.includes('1080p')?'1080p':m.res[m.res.length-1];if(!m.ratios.includes(o.ratio))o.ratio=m.ratios[0];if(!m.audio)o.audio=false},
price:(s,t,m)=>t.text?m.price*2:w3(s,t,m),
summary:(s,t,m)=>t.text||s.ws==='Edit'?[[m.name,'model']]:[[s.opts.dur,'dur'],[s.opts.res,'res'],[s.opts.ratio,'ratio'],[m.audio?(s.opts.audio?'Audio on':'Audio off'):'Silent',m.audio?'audio':'model']],
settings:(s,t,m)=>{const x=[{t:'model'}];if(t.text)return x;if(t.id==='video-upscaling')return x.concat({t:'seg',k:'factor',label:'Upscale factor',o:['2×','4×'],h:s.opts.factor==='2×'?'Up to 1440p.':'Up to 4K · 2× price.'});if(['video-translation','video-dubbing'].includes(t.id))return x.concat({t:'list',k:'lang',label:'Target language',items:['Spanish','French','German','Japanese','Portuguese','Hindi','Korean','Arabic'].map(v=>({v}))});if(s.ws==='Edit')return x;
 return x.concat([{t:'seg',k:'dur',label:'Duration',o:m.durs.map(d=>d+'s'),r:s=>(w3(s,t,m)).toFixed(2)+' total'},{t:'seg',k:'res',label:'Resolution',o:m.res,h:RS[s.opts.res]>1?RS[s.opts.res]+'× price.':s.opts.res==='480p'?'Cheapest.':''},{t:'ratio',k:'ratio',label:'Aspect ratio',map:Object.fromEntries(Object.entries(RAT).filter(([k])=>m.ratios.includes(k)))}].concat(m.audio?[{t:'toggle',k:'audio',label:'Generate audio',h:'Synced sound and ambience · +0.40.'}]:[]).concat([{t:'adv',items:[{t:'pills',k:'cam',label:'Camera motion',o:['Auto','Static','Dolly in','Orbit','Handheld','Drone','Tilt up']},{t:'text',k:'neg',label:'Negative prompt',rows:3,ph:'Avoid: text, watermark, jitter, morphing…'},{t:'text',k:'seed',label:'Seed',ph:'Random'},{t:'toggle',k:'loop',label:'Seamless loop',h:'Ends where it begins, when supported.'}]}]))},
thumb:i=>scene(i.seed||3),
skel:s=>{const [w,h]=RAT[s.opts.ratio]||RAT['16:9'];return `<div class="tile shim" style="aspect-ratio:${w}/${h};max-height:400px;margin:0 auto;width:min(100%,${Math.round(400*w/h)}px)"></div>`},
make:(s,t,m,id)=>{if(t.text)return{id,tool:t.label,model:m,prompt:s.prompt,meta:'Text result',text:AN,badge:'Aa'};const d=parseInt(s.opts.dur)||8;return{id,tool:t.label,model:m,prompt:s.prompt,meta:`${s.opts.dur} · ${s.opts.res} · ${s.opts.ratio}`,seed:Math.floor(Math.random()*60)+2,dur:d,ratio:s.opts.ratio,badge:s.opts.dur}},
media:(i,s)=>{if(i.text)return `<div class="tx">${i.text.map(([a,b])=>`<p><time>${a}</time><span>${b}</span></p>`).join('')}</div>`;const [w,h]=RAT[i.ratio]||RAT['16:9'],p=s.play===i.id;return `<div class="tile" style="aspect-ratio:${w}/${h};max-height:480px;margin:0 auto;width:min(100%,${Math.round(480*w/h)}px);background-image:${scene(i.seed)}"><span class="bdg">${i.meta}</span><button class="pbn" data-act="play" data-id="${i.id}" aria-label="${p?'Pause':'Play'}"><span>${I(p?'pause':'play',22)}</span></button><div class="vb"><span class="ptm">${fmtT((s.pos[i.id]||0)*i.dur)}</span><div><i style="width:${(s.pos[i.id]||0)*100}%"></i></div><span>${fmtT(i.dur)}</span></div></div>`}});
</script></body></html>
