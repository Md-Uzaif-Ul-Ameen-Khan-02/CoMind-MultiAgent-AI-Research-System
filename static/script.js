let reportMarkdown = '';

document.addEventListener('DOMContentLoaded', () => feather.replace());

function setPrompt(text) {
    const input = document.getElementById('topic-input');
    input.value = text;
    input.focus();
}

function switchTab(tabId) {
    document.querySelectorAll('.tab-pane, .stream-tab').forEach(el => el.classList.remove('active'));
    document.getElementById(`tab-${tabId}`).classList.add('active');
    event.currentTarget.classList.add('active');
}

function setStepState(step, state) {
    const node = document.getElementById(`step-${step}`);
    node.classList.remove('running', 'done');
    if (state !== 'idle') node.classList.add(state);
    node.querySelector('.node-status').innerText =
        { idle: 'IDLE', running: 'PROCESSING', done: 'COMPLETE' }[state];
}

function showToast(message, isError = false) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<i data-feather="${isError ? 'alert-triangle' : 'check-circle'}"></i> <span></span>`;
    toast.querySelector('span').textContent = message;
    document.getElementById('toast-container').appendChild(toast);
    feather.replace();
    setTimeout(() => toast.remove(), 5000);
}

// Reports are built from scraped web pages, so sanitize before inserting as HTML
function renderMarkdown(id, text) {
    const el = document.getElementById(id);
    if (window.DOMPurify) el.innerHTML = DOMPurify.sanitize(marked.parse(text));
    else el.innerText = text;
}

const targets = { search: 'out-search', reader: 'out-reader', writer: 'out-report', critic: 'out-critic' };

function handleEvent(data) {
    if (data.error) throw new Error(data.error);
    setStepState(data.step, data.status);
    if (data.status !== 'done') return;
    if (data.step === 'writer') reportMarkdown = data.output;
    if (data.step === 'writer' || data.step === 'critic') renderMarkdown(targets[data.step], data.output);
    else document.getElementById(targets[data.step]).innerText = data.output;
}

document.getElementById('run-btn').addEventListener('click', async () => {
    const topic = document.getElementById('topic-input').value.trim();
    if (!topic) return showToast('Please specify a research target objective.', true);

    const runBtn = document.getElementById('run-btn');
    const label = runBtn.querySelector('.btn-text');
    runBtn.disabled = true;
    label.innerText = 'Synthesizing...';
    reportMarkdown = '';
    Object.keys(targets).forEach(step => setStepState(step, 'idle'));
    Object.values(targets).forEach(id => document.getElementById(id).innerText = 'Waiting...');
    document.getElementById('empty-state').classList.add('hidden');
    document.getElementById('results-display').classList.remove('hidden');

    try {
        const res = await fetch('/api/research', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ topic })
        });
        if (!res.ok) throw new Error(`Server returned ${res.status}`);

        // The server sends one JSON object per line as each agent progresses
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop();
            lines.filter(Boolean).forEach(line => handleEvent(JSON.parse(line)));
        }
        if (!document.getElementById('step-critic').classList.contains('done'))
            throw new Error('Connection closed before the pipeline finished.');
        showToast('CoMind research cycle completed!');
    } catch (err) {
        console.error(err);
        showToast(err.message, true);
    } finally {
        runBtn.disabled = false;
        label.innerText = 'Execute CoMind Pipeline';
    }
});

function downloadReport() {
    if (!reportMarkdown) return;
    const url = URL.createObjectURL(new Blob([reportMarkdown], { type: 'text/markdown' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `CoMind_Report_${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
}
