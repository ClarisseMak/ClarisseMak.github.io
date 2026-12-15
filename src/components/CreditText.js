import { h } from 'vue'

// Only paired ** markers have meaning here. Keep names, links and HTML as text.
export default function CreditText({ text }) {
  return text.split(/\*\*([\s\S]+?)\*\*/g).map((part, i) => (i % 2 ? h('strong', part) : part))
}
CreditText.props = ['text']
