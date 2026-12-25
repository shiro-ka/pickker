const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const HOME = (u => u.origin + u.pathname)(new URL(document.documentElement.dataset.home || '/', location.href));
