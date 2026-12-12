function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function renderBlock(block) {
  if (block.type === 'heading') {
    const level = Math.min(Math.max(Number(block.level) || 1, 1), 4);
    return `<h${level}>${escapeHtml(block.text)}</h${level}>`;
  }
  if (block.type === 'list') {
    return `<ul>${block.items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`;
  }
  return `<p>${escapeHtml(block.text)}</p>`;
}

function renderShape(shape) {
  const x = Number(shape.x);
  const y = Number(shape.y);
  const width = Number(shape.width);
  const height = Number(shape.height);
  if (![x, y, width, height].every(Number.isFinite)) return '';
  if (shape.kind === 'ellipse') {
    return `<ellipse cx="${x + width / 2}" cy="${y + height / 2}" rx="${width / 2}" ry="${height / 2}"/>`;
  }
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="1"/>`;
}

export function buildStandaloneHtml(title, slides, shapes, theme) {
  const renderedSlides = slides.map((slide, index) => {
    const blocks = slide.blocks.map(renderBlock).join('');
    const vectorShapes = shapes
      .filter((shape) => shape.slideId === slide.id)
      .map(renderShape)
      .join('');
    return `<section class="slide${index ? '' : ' visible'}"><div class="content">${blocks}</div><svg viewBox="0 0 100 100" preserveAspectRatio="none">${vectorShapes}</svg><footer>${index + 1} / ${slides.length}</footer></section>`;
  }).join('');
  const accent = /^#[\da-f]{6}$/i.test(theme.accent) ? theme.accent : '#00e5ff';
  const background = /^#[\da-f]{6}$/i.test(theme.background) ? theme.background : '#0d1117';
  const safeTitle = escapeHtml(title);

  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${safeTitle}</title><style>*{box-sizing:border-box}body{margin:0;background:#080b10;color:#f5f8fc;font:16px system-ui;display:grid;place-items:center;min-height:100vh}.slide{position:relative;display:none;overflow:hidden;width:min(92vw,1200px);aspect-ratio:16/9;padding:8%;background:${background};border:1px solid #ffffff22;border-radius:20px}.slide.visible{display:flex;flex-direction:column;justify-content:center}.content{position:relative;z-index:1}.slide h1,.slide h2,.slide h3,.slide h4{color:${accent};line-height:1.1}.slide h1{font-size:clamp(2rem,7vw,5rem)}.slide h2{font-size:clamp(1.7rem,5vw,3.8rem)}.slide p,.slide li{line-height:1.5}.slide svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}.slide svg rect,.slide svg ellipse{fill:${accent}18;stroke:${accent};stroke-width:.4;vector-effect:non-scaling-stroke}footer{position:absolute;bottom:5%;left:7%;right:7%;font:10px monospace;letter-spacing:.1em;color:#9aa8b5}button{position:fixed;bottom:1.5rem;padding:.7rem 1rem;border:1px solid #ffffff55;border-radius:2rem;background:#111923;color:white;cursor:pointer}#prev{left:1rem}#next{right:1rem}#count{position:fixed;top:1rem;right:1rem;font:12px monospace;color:#dce7ef}@media print{body{display:block;background:white}.slide,.slide.visible{display:flex;min-height:100vh;width:100%;border:0;border-radius:0;page-break-after:always;break-after:page;color:#111;background:white!important}.slide h1,.slide h2,.slide h3{color:#0759a5}button,#count{display:none}}</style><main>${renderedSlides}</main><output id="count"></output><button id="prev">← Previous</button><button id="next">Next →</button><script>const pages=[...document.querySelectorAll('.slide')];let i=0;function draw(){pages.forEach((page,index)=>page.classList.toggle('visible',index===i));document.querySelector('#count').textContent=(i+1)+' / '+pages.length}document.querySelector('#prev').onclick=()=>{i=Math.max(0,i-1);draw()};document.querySelector('#next').onclick=()=>{i=Math.min(pages.length-1,i+1);draw()};onkeydown=e=>{if(e.key==='ArrowRight'||e.key===' '){i=Math.min(pages.length-1,i+1);draw()}if(e.key==='ArrowLeft'){i=Math.max(0,i-1);draw()}};draw();</script></html>`;
}
