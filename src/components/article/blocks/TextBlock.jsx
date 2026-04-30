export default function TextBlock({ block }) {
  const html = block.html || `<p>${escapeHtml(block.text || '')}</p>`;
  return (
    <div className="am-block am-text-block">
      <div className="am-text-body" dangerouslySetInnerHTML={{ __html: sanitize(html) }} />
    </div>
  );
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// 只允许几种安全的标签，去掉 script/onX 等
function sanitize(html) {
  let out = String(html);
  out = out.replace(/<script[\s\S]*?<\/script>/gi, '');
  out = out.replace(/ on\w+="[^"]*"/gi, '');
  out = out.replace(/ on\w+='[^']*'/gi, '');
  out = out.replace(/javascript:/gi, '');
  return out;
}
