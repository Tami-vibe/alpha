export const style = `
.particle-morph{--pm-scroll:600svh;position:relative;width:100%;height:var(--pm-scroll);background:#000;color:#f5f5f7;isolation:isolate}
.particle-morph *{box-sizing:border-box}
.pm-stage{position:sticky;top:72px;height:calc(100svh - 72px);min-height:480px;overflow:hidden;background:#000}
.pm-canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.pm-bar{position:absolute;top:28px;left:5%;right:5%;z-index:4;display:flex;align-items:start;justify-content:space-between;gap:20px}
.pm-bar h2{font-family:inherit;font-size:13px;font-weight:500;line-height:1.4;letter-spacing:.04em;margin:0}
.pm-bar p{margin:5px 0 0;color:#96969e;font-size:11px}
.pm-tools{display:flex;align-items:start;gap:12px;font-size:11px}
.pm-tools button,.pm-tools summary{border:1px solid #48484c;border-radius:99px;padding:9px 14px;cursor:pointer;color:inherit;background:#000;font:inherit}
.pm-settings{position:relative}
.pm-settings>div{position:absolute;right:0;top:42px;width:235px;background:#111114;padding:18px;border:1px solid #48484c;display:grid;gap:12px}
.pm-settings label{display:grid;gap:5px;font-size:12px}
.pm-settings select,.pm-settings input{width:100%;accent-color:#3157ff;color:inherit;background:#222228;border:1px solid #55555e;padding:5px}
.pm-colors{display:flex;gap:6px}.pm-colors input{height:30px;padding:2px}
.pm-copy{position:absolute;z-index:2;left:7%;top:32%;width:min(36%,490px);pointer-events:none}
.pm-copy small,.pm-video small{display:block;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#adadb8;margin-bottom:22px}
.pm-copy h3{font-size:clamp(38px,4.4vw,76px);font-weight:400;letter-spacing:-.045em;line-height:1.06;margin:0 0 23px;text-wrap:balance}
.pm-copy p{max-width:33ch;color:#aaaab5;line-height:1.6;font-size:clamp(14px,1.15vw,17px);margin:0}
.pm-video{position:absolute;z-index:3;inset:18% 12% 14%;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;pointer-events:none}
.pm-video h3{font-weight:400;font-size:clamp(28px,4vw,56px);letter-spacing:-.04em;margin:0 0 24px}
.pm-video-frame{aspect-ratio:16/9;width:min(100%,880px);background:#0a0a0d;border:1px solid #34343d;display:grid;place-content:center;padding:25px}
.pm-video-frame p{font-size:clamp(18px,2.4vw,32px);margin:0 0 12px}.pm-video-frame span{font-size:13px;color:#a1a1ad;max-width:36ch;line-height:1.6;margin:auto}
.pm-video video{width:100%;height:100%;object-fit:contain;background:#000}
.pm-finale{position:absolute;z-index:3;inset:20% 7% 16%;display:flex;flex-direction:column;justify-content:center;text-align:center}
.pm-finale>small{font-size:11px;letter-spacing:.13em;text-transform:uppercase;color:#b3b3bf;margin-bottom:48px}
.pm-cta-groups{display:grid;grid-template-columns:1fr 1fr;gap:7vw;align-items:start}
.pm-cta-group h3{font-size:clamp(27px,3vw,48px);font-weight:400;letter-spacing:-.04em;line-height:1.12;margin:0 0 20px;text-wrap:balance}
.pm-cta-group p{font-size:clamp(14px,1.2vw,17px);color:#c0c0cb;line-height:1.6;min-height:3.2em;max-width:35ch;margin:0 auto 30px}
.pm-cta{position:relative;isolation:isolate;display:inline-flex;align-items:center;justify-content:center;gap:18px;min-width:230px;height:56px;padding:0 28px;border-radius:999px;font-size:14px;font-weight:500;text-decoration:none;overflow:hidden;white-space:nowrap}
.pm-cta-primary{background:var(--color-signal,#ef3b36);color:#111;border:1px solid transparent}
.pm-cta-explore{color:#fff;border:1px solid #fff;background:transparent}
.pm-cta-fill{position:absolute;inset:0;background:#fff;transform:scaleX(0);transform-origin:left;pointer-events:none}
.pm-cta-light,.pm-cta-dark{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none}
.pm-cta-dark{color:#111;clip-path:inset(0 100% 0 0)}
.pm-cta:focus-visible{outline:2px solid #fff;outline-offset:6px}
@media(max-width:800px){.pm-finale{inset:18% 6% 12%}.pm-cta-groups{gap:24px}.pm-cta-group h3{font-size:30px}.pm-cta-group p{font-size:14px}.pm-cta{min-width:220px}.pm-finale>small{margin-bottom:36px}}
@media(max-width:600px){.pm-finale{inset:17% 7% 9%}.pm-cta-groups{grid-template-columns:1fr;gap:40px}.pm-cta-group h3{font-size:28px;margin-bottom:12px}.pm-cta-group p{font-size:13px;min-height:0;margin-bottom:20px;max-width:30ch}.pm-cta{height:50px;min-width:230px}.pm-finale>small{margin-bottom:30px}}
.pm-foot{position:absolute;z-index:3;left:5%;right:5%;bottom:28px;display:flex;align-items:center;gap:20px;font-size:11px;color:#aaaab5}
.pm-track{height:1px;background:#35353d;flex:1;overflow:hidden}.pm-track i{display:block;width:100%;height:100%;background:#f4f4f6;transform:scaleX(0);transform-origin:left}
.particle-morph button:focus-visible,.particle-morph summary:focus-visible,.particle-morph select:focus-visible,.particle-morph input:focus-visible{outline:2px solid #7691ff;outline-offset:4px}
@media(max-width:800px){.pm-copy{left:7%;top:17%;width:86%}.pm-copy h3{max-width:15ch;font-size:clamp(32px,6.5vw,52px)}.pm-copy p{max-width:38ch;font-size:14px}.pm-copy small{margin-bottom:16px}.pm-video{inset:20% 6% 15%}.pm-bar{top:20px}.pm-foot{bottom:20px}.pm-tools{gap:6px}.pm-tools button,.pm-tools summary{padding:8px 10px}.pm-bar h2{max-width:20ch;font-size:12px}}
@media(max-width:450px){.pm-bar{left:6%;right:6%}.pm-bar p{max-width:18ch}.pm-copy{top:20%}.pm-copy h3{font-size:36px;max-width:14ch}.pm-copy p{max-width:30ch;font-size:13px}.pm-video small{font-size:9px}.pm-video-frame{padding:18px}.pm-settings>div{width:220px}.pm-tools{font-size:10px}}
.particle-morph.pm-reduced{height:auto}.pm-reduced .pm-stage{position:relative;top:auto;height:auto;min-height:0;overflow:visible;padding:100px 6% 40px}.pm-reduced .pm-canvas{position:relative;height:400px;width:100%;display:block}.pm-reduced .pm-copy{position:relative;top:auto;left:auto;width:100%;max-width:720px;margin:50px auto}.pm-reduced .pm-copy h3{font-size:clamp(32px,5vw,60px);max-width:22ch}.pm-reduced .pm-copy p{max-width:50ch}.pm-reduced .pm-video{position:relative;inset:auto;margin:60px auto 0;pointer-events:auto}.pm-reduced .pm-finale{position:relative;inset:auto;margin:80px auto 30px;max-width:1100px}.pm-reduced .pm-foot{display:none}

#journey:not([data-phase="1"]) .pm-foot > span:last-child{display:none}
#journey .pm-stage:has(.pm-sound) .pm-foot{right:calc(5% + 102px)}
#journey .pm-sound{position:absolute;z-index:5;right:5%;bottom:14px;display:flex;align-items:center;gap:8px;min-height:44px;padding:0 3px;color:#d7d9df;font:500 11px var(--font-mono);white-space:nowrap;cursor:pointer}
#journey .pm-sound::before{content:"";width:2px;height:5px;background:currentColor;box-shadow:4px -2px currentColor,4px 2px currentColor,8px 0 currentColor;margin-right:8px}
#journey .pm-sound[aria-pressed=true]::before{color:var(--color-signal)}
#journey .pm-sound:hover{color:#fff}
@media(max-width:800px){#journey .pm-sound{bottom:6px}#journey .pm-stage:has(.pm-sound) .pm-foot{right:calc(5% + 92px);gap:8px;font-size:10px}}
@media(max-height:680px){#journey .pm-sound{bottom:0}}
`;
