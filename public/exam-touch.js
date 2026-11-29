'use strict';

const ExamTouch = {
  attach() {
    const workspace = ExamWorkspace;
    const paper = workspace.paper;
    const packet = Hub.packet;
    if (!workspace.active() || packet.schema !== 2) return;
    const sections = paper.querySelectorAll('.flow-paper-section');
    packet.blocks.forEach((block, index) => {
      if (block.kind === 'cloze') this.cloze(sections[index], block);
      if (block.kind === 'gap-seven') this.gaps(sections[index], block);
    });
    if (PublicApp.session.authenticated && Hub.packetMeta?.revision && !Hub.review && !Hub.writtenMeta)
      this.cloud(workspace.tools, packet);
  },

  cloze(section, block) {
    const byNumber = new Map(block.questions.map((q, i) => [String(q.id), i]));
    const paragraphs = section.querySelectorAll('.reading p');
    for (const p of paragraphs) {
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      for (const node of nodes) {
        const parts = node.data.split(/(\[\d+\])/g);
        if (parts.length < 2) continue;
        node.replaceWith(...parts.map(part => {
          const number = part.slice(1, -1);
          if (!part.startsWith('[') || !byNumber.has(number)) return part;
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'exam-inline-blank';
          button.textContent = part;
          button.setAttribute('aria-label', '跳到完形第 ' + number + ' 空');
          button.onclick = () => {
            const jump = ExamWorkspace.tools.querySelector('[data-exam-jump="'+number+'"]');
            if (jump) {
              jump.click();
              const question = section.querySelector('.exam-active-question');
              question?.scrollIntoView({block: 'center'});
            }
          };
          return button;
        }));
      }
    }
  },

  gaps(section, block) {
    block.questions.forEach((q, i) => {
      const question = section.querySelectorAll('.flow-mixed-question')[i];
      const input = question.querySelector('input[data-flow-answer]');
      if (!input || Hub.review || q.kind !== 'order') return;
      const options = Object.keys(q.paragraphs);
      if (options.length !== 7 || !options.every(k => /^[A-G]$/.test(k))) return;
      const group = document.createElement('fieldset');
      group.className = 'exam-gap-choices';
      const legend = document.createElement('legend');
      legend.textContent = '逐空选择';
      group.append(legend);
      const slots = Array.from({length:5}, (_, i) => {
        const label = document.createElement('label');
        label.append('第 ' + (i + 1) + ' 空 ');
        const select = document.createElement('select');
        select.add(new Option('待选', '-'));
        options.forEach(key => select.add(new Option(key, key)));
        select.onchange = () => {
          input.value = slots.map(slot => slot.value).join('').replace(/-+$/, '');
          input.dispatchEvent(new Event('input', {bubbles:true}));
        };
        label.append(select);
        group.append(label);
        return select;
      });
      const reflect = () => {
        const values = input.value.toUpperCase().replace(/\s/g, '');
        slots.forEach((slot, i) => { slot.value = options.includes(values[i]) ? values[i] : '-'; });
      };
      reflect();
      input.addEventListener('input', reflect);
      input.closest('label').after(group);
    });
  },

  cloud(tools, packet) {
    const panel = document.createElement('div');
    panel.className = 'exam-mode-row';
    const load = document.createElement('button');
    const save = document.createElement('button');
    const status = document.createElement('span');
    status.setAttribute('role', 'status');
    for (const button of [save, load]) {
      button.type = 'button';
      button.className = 'btn secondary';
    }
    save.textContent = '保存跨设备草稿';
    load.textContent = '读取跨设备草稿';
    panel.append(save, load, status);
    tools.append(panel);
    const url = '/api/exam-draft?packet=' + encodeURIComponent(packet.id);
    const versionKey = StudyFlow.draftKey(packet.id) + ':cloud-revision';
    let revision = 0;
    try { revision = Number(localStorage.getItem(versionKey)) || 0; } catch {}
    const remember = value => {
      revision = value;
      try { localStorage.setItem(versionKey, String(value)); } catch {}
    };
    const current = () => panel.isConnected && Hub.packet === packet && !Hub.review && !Hub.writtenMeta;
    async function sync(writing) {
      load.disabled = save.disabled = true;
      status.textContent = writing ? '正在保存…' : '正在读取…';
      try {
        const timer = Hub.writtenTimer;
        const elapsedSeconds = (timer?.elapsed || 0) + (timer?.running ? (Date.now() - timer.lastStart) / 1000 : 0);
        const draft = {answers: {...Hub.answers}, elapsedSeconds: Math.max(0, elapsedSeconds), index: ExamWorkspace.index};
        const response = await fetch(url, writing ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({revision, draft})} : {cache:'no-store'});
        const result = await response.json();
        if (!current()) return;
        if (!response.ok) throw Error(result.error || '同步失败，请重试。');
        if (writing) {
          remember(result.revision);
          status.textContent = '已保存本次点击时的作答。';
          return;
        }
        if (!result.draft) { remember(0); status.textContent = '此卷尚无跨设备草稿。'; return; }
        if (!confirm('用云端草稿替换当前页面的作答、题号与计时？')) { status.textContent = '已保留当前作答。'; return; }
        Hub.pauseTimer();
        const ids = new Set(ExamWorkspace.items(packet).map(item => item.id));
        Hub.answers = Object.fromEntries(Object.entries(result.draft.answers).filter(([id]) => ids.has(id)));
        const elapsed = Math.min(packet.minutes * 60, result.draft.elapsedSeconds);
        Hub.writtenTimer = {id:packet.id, elapsed, remaining:packet.minutes*60-elapsed, running:false};
        ExamWorkspace.index = Math.min(result.draft.index, Math.max(0, ids.size-1));
        StudyFlow.aiGrades = {}; StudyFlow.manualScores = {}; StudyFlow.mixedResult = null;
        remember(result.revision);
        StudyFlow.saveDraft();
        StudyFlow.renderMixed();
        toast('已恢复跨设备草稿。');
      } catch (error) { if (current()) status.textContent = error.message || '网络暂不可用，作答仍在本机。'; }
      finally { load.disabled = save.disabled = false; }
    }
    load.onclick = () => sync(false);
    save.onclick = () => sync(true);
  }
};
