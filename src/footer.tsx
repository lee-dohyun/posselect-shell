import { createRoot } from 'react-dom/client';
import { Footer } from './components/Footer';
import { FOOTER_DOCUMENT_CSS, SHELL_CSS } from './styles';

class PosselectFooterElement extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;

    const shadow = this.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = SHELL_CSS;
    shadow.appendChild(style);

    const mountPoint = document.createElement('div');
    shadow.appendChild(mountPoint);

    createRoot(mountPoint).render(<Footer />);
  }
}

const DOCUMENT_STYLE_ID = 'posselect-footer-layout';

if (!customElements.get('posselect-footer')) {
  if (!document.getElementById(DOCUMENT_STYLE_ID)) {
    const layout = document.createElement('style');
    layout.id = DOCUMENT_STYLE_ID;
    layout.textContent = FOOTER_DOCUMENT_CSS;
    document.head.appendChild(layout);
  }
  customElements.define('posselect-footer', PosselectFooterElement);
}
