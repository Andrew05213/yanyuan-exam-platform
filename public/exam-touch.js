'use strict'

const ExamTouch = {
  attach() {
    const workspace = ExamWorkspace
    const paper = workspace.paper
    const packet = Hub.packet
    if (!workspace.active() || packet.schema !== 2) return
    const sections = paper.querySelectorAll('.flow-paper-section')
    packet.blocks.forEach((block, index) => {
      if (block.kind === 'cloze') this.cloze(sections[index], block)
      if (block.kind === 'gap-seven') this.gaps(sections[index], block)
    })
  },

  cloze(section, block) {
    const byNumber = new Map(block.questions.map((q, i) => [String(q.id), i]))
    const paragraphs = section.querySelectorAll('.reading p')
    for (const p of paragraphs) {
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT)
      const nodes = []
      while (walker.nextNode()) nodes.push(walker.currentNode)
      for (const node of nodes) {
        const parts = node.data.split(/(\[\d+\])/g)
        if (parts.length < 2) continue
        node.replaceWith(
          ...parts.map((part) => {
            const number = part.slice(1, -1)
            if (!part.startsWith('[') || !byNumber.has(number)) return part
            const button = document.createElement('button')
            button.type = 'button'
            button.className = 'exam-inline-blank'
            button.textContent = part
            button.setAttribute('aria-label', '跳到完形第 ' + number + ' 空')
            button.onclick = () => {
              const jump = ExamWorkspace.tools.querySelector('[data-exam-jump="' + number + '"]')
              if (jump) {
                jump.click()
                const question = section.querySelector('.exam-active-question')
                question?.scrollIntoView({ block: 'center' })
              }
            }
            return button
          }),
        )
      }
    }
  },

  gaps(section, block) {
    block.questions.forEach((q, i) => {
      const question = section.querySelectorAll('.flow-mixed-question')[i]
      const input = question.querySelector('input[data-flow-answer]')
      if (!input || Hub.review || q.kind !== 'order') return
      const options = Object.keys(q.paragraphs)
      if (options.length !== 7 || !options.every((k) => /^[A-G]$/.test(k))) return
      const group = document.createElement('fieldset')
      group.className = 'exam-gap-choices'
      const legend = document.createElement('legend')
      legend.textContent = '逐空选择'
      group.append(legend)
      const slots = Array.from({ length: 5 }, (_, i) => {
        const label = document.createElement('label')
        label.append('第 ' + (i + 1) + ' 空 ')
        const select = document.createElement('select')
        select.add(new Option('待选', '-'))
        options.forEach((key) => select.add(new Option(key, key)))
        select.onchange = () => {
          input.value = slots
            .map((slot) => slot.value)
            .join('')
            .replace(/-+$/, '')
          input.dispatchEvent(new Event('input', { bubbles: true }))
        }
        label.append(select)
        group.append(label)
        return select
      })
      const reflect = () => {
        const values = input.value.toUpperCase().replace(/\s/g, '')
        slots.forEach((slot, i) => {
          slot.value = options.includes(values[i]) ? values[i] : '-'
        })
      }
      reflect()
      input.addEventListener('input', reflect)
      input.closest('label').after(group)
    })
  },
}
