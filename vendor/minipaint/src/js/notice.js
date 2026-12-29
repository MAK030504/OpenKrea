// Keep local progress nodes (e.g. directory import's Stop button) interactive.
function show(kind) {
  return (content, seconds = 4) => {
    const node = document.createElement('div')
    node.className = kind
    node.setAttribute('role', kind === 'error' ? 'alert' : 'status')
    const setContent = value => node.replaceChildren(value instanceof Node ? value : String(value))
    setContent(content)
    document.getElementById('notifications').append(node)
    const dismiss = () => node.remove()
    if (seconds) setTimeout(dismiss, seconds * 1000)
    return { dismiss, setContent }
  }
}

export default {
  message: show('message'), success: show('success'), warning: show('warning'), error: show('error'),
}
