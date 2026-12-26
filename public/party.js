/* Countdown to the New Year in Thailand, with fireworks at midnight.
   Rehearse with ?countdown=10 on the big screen (seconds until "midnight"). */
(function () {
  "use strict";
  const boxes = document.querySelectorAll("[data-countdown]");
  if (!boxes.length) return;

  const rehearsal = Number(new URLSearchParams(location.search).get("countdown"));
  const target = rehearsal > 0
    ? Date.now() + rehearsal * 1000
    : Date.parse("2027-01-01T00:00:00+07:00");
  let celebrated = false;
  const tr = (s) => (window.t ? window.t(s) : s);
  const two = (n) => String(n).padStart(2, "0");

  function tick() {
    const left = Math.ceil((target - Date.now()) / 1000);
    let label, value;
    if (left > 0) {
      const days = Math.floor(left / 86400);
      const clock = two(Math.floor(left / 3600) % 24) + ":" + two(Math.floor(left / 60) % 60) + ":" + two(left % 60);
      label = tr("อีกเท่านี้ถึงปีใหม่");
      value = (days ? days + " " + tr("วัน") + " " : "") + clock;
    } else {
      label = tr("สวัสดีปีใหม่");
      value = "2570";
      // Fire only when midnight happens while this screen is open (or just did).
      if (!celebrated && left > -600) fireworks();
      celebrated = true;
    }
    boxes.forEach((box) => {
      box.querySelector("small").textContent = label;
      box.querySelector("b").textContent = value;
      box.classList.toggle("last-minute", left > 0 && left <= 60);
    });
  }

  function fireworks() {
    if (!document.body.dataset.fireworks) return;
    const greeting = document.createElement("div");
    greeting.className = "midnight";
    greeting.innerHTML = "<strong></strong><span>2570</span>";
    greeting.firstChild.textContent = tr("สวัสดีปีใหม่");
    document.body.appendChild(greeting);
    setTimeout(() => greeting.remove(), 15000);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const canvas = document.createElement("canvas");
    canvas.className = "fireworks";
    document.body.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    const colors = ["#ff3d9a", "#ffc83d", "#38e8d6", "#fff6ea"];
    let sparks = [], frame = 0;

    (function draw() {
      if (frame % 28 === 0 && frame < 720) {
        const x = canvas.width * (0.12 + Math.random() * 0.76);
        const y = canvas.height * (0.1 + Math.random() * 0.45);
        const color = colors[Math.floor(Math.random() * colors.length)];
        for (let i = 0; i < 70; i++) {
          const angle = (Math.PI * 2 * i) / 70, speed = 1.5 + Math.random() * 4.5;
          sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, color });
        }
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      sparks = sparks.filter((s) => s.life > 0);
      for (const s of sparks) {
        s.x += s.vx; s.y += s.vy; s.vy += 0.045; s.vx *= 0.985; s.life -= 0.013;
        ctx.globalAlpha = Math.max(0, s.life);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      if (++frame < 840) requestAnimationFrame(draw);
      else canvas.remove();
    })();
  }

  tick();
  setInterval(tick, 500);
})();
