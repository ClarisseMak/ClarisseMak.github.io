import { h } from 'vue'
import { Lexer } from 'marked'

// Keep the approved type scale. Never turn input HTML into DOM nodes or
// fetch images referenced from text outside the asset approval process.
function inline(tokens) {
  return tokens.map((token) => {
    switch (token.type) {
      case 'em':
      case 'strong':
        return h(token.type, inline(token.tokens))
      case 'br':
        return h('br')
      case 'codespan':
        return h('code', token.text)
      case 'link':
        if (URL.canParse(token.href) && new URL(token.href).protocol === 'https:') {
          return h(
            'a',
            { href: token.href, target: '_blank', rel: 'noopener noreferrer' },
            inline(token.tokens),
          )
        }
        return token.text
      default:
        return token.text ?? token.raw
    }
  })
}

export default function Statement({ text }) {
  return h('div', { class: 'writing' }, inline(Lexer.lexInline(text)))
}
Statement.props = ['text']
