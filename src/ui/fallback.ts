import { MAGNUS_PROFILE, PROCESS_PRESETS, PROJECT_CASES } from '../data/magnusData';
import { compileBoringProcess } from '../engine/processCompiler';
import type { CompiledWorkflow } from '../types';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderWebGLFallback(root: HTMLElement, reason?: string): void {
  let activeWf: CompiledWorkflow = compileBoringProcess(PROCESS_PRESETS[0].prompt);

  function renderResultHtml(wf: CompiledWorkflow): string {
    const manualHrs = Number((wf.hoursSavedPerWeek / Math.max(0.15, wf.straightThroughRate * 0.85)).toFixed(1));
    const autoHrs = Math.max(0.4, Number((manualHrs - wf.hoursSavedPerWeek).toFixed(1)));
    return `
      <div class="rt-fb-wf-head">
        <div>
          <div class="rt-kicker">${escapeHtml(wf.domain)}</div>
          <h3>${escapeHtml(wf.title)}</h3>
          <p class="rt-fb-muted">${escapeHtml(wf.afterOutcome)}</p>
        </div>
        <div class="rt-fb-kpis">
          <div><strong>${wf.hoursSavedPerWeek}h</strong><span>saved / wk</span></div>
          <div><strong>${Math.round(wf.straightThroughRate * 100)}%</strong><span>auto STP</span></div>
          <div><strong>$${wf.monthlyRunCostUsd}</strong><span>est. AI / mo</span></div>
        </div>
      </div>
      <div class="rt-fb-compare">
        <span>Manual: ${manualHrs} hrs/wk</span>
        <span>&rarr;</span>
        <span class="rt-fb-green">Automated: ${autoHrs} hrs/wk</span>
      </div>
      <div class="rt-fb-nodes">
        ${wf.nodes
          .map(
            (n, i) => `
          <div class="rt-fb-node">
            <div class="rt-fb-node-top">
              <span class="rt-mono">0${i + 1} &middot; ${escapeHtml(n.title)}</span>
              <span class="rt-fb-badge">${escapeHtml(n.mode.toUpperCase())} &middot; ${n.latencyMs}ms</span>
            </div>
            <p>${escapeHtml(n.ruleSummary)}</p>
          </div>`
          )
          .join('')}
      </div>
      <div class="rt-fb-proof">
        <strong>${escapeHtml(wf.magnusProof.badge)}:</strong> ${escapeHtml(wf.magnusProof.headline)}
      </div>
    `;
  }

  root.innerHTML = `
    <div class="rt-fallback" role="main">
      <header class="rt-fb-top">
        <div>
          <div class="rt-fb-brand"><span class="rt-brand-dot"></span> MAGNUS RASMUSSEN</div>
          <div class="rt-fb-sub">${escapeHtml(MAGNUS_PROFILE.role)} &middot; ${escapeHtml(MAGNUS_PROFILE.location)}</div>
        </div>
        <div class="rt-fb-actions">
          <a class="rt-pill rt-pill-learn" href="${MAGNUS_PROFILE.learnUrl}" target="_blank" rel="noopener noreferrer">
            Learn Games &nearr;
          </a>
          <a class="rt-pill rt-pill-accent" href="mailto:${MAGNUS_PROFILE.email}">
            Email Magnus
          </a>
        </div>
      </header>

      <section class="rt-fb-hero">
        <div class="rt-kicker">THE RED THREAD &middot; ACCESSIBLE 2D EDITION</div>
        <h1>${escapeHtml(MAGNUS_PROFILE.tagline)}</h1>
        <p class="rt-fb-notice">
          Your browser is running without 3D WebGL acceleration${reason ? ` (${escapeHtml(reason)})` : ''}.
          You still have full access to Magnus's live AI workflow compiler, CV, and projects — or jump straight to
          <a href="${MAGNUS_PROFILE.learnUrl}" target="_blank" rel="noopener noreferrer">learn.magnusrasmussen.dk &nearr;</a>.
        </p>
      </section>

      <section class="rt-fb-card">
        <div class="rt-kicker">THE LOOM &middot; LIVE PROCESS COMPILER</div>
        <h2>Test Your Boring Process</h2>
        <div class="rt-fb-presets">
          ${PROCESS_PRESETS.map(
            (p, idx) => `<button type="button" class="rt-preset-chip" data-fb-preset="${idx}">${escapeHtml(p.label)}</button>`
          ).join('')}
        </div>
        <div class="rt-fb-input-row">
          <textarea id="rt-fb-input" class="rt-textarea" rows="2">${escapeHtml(PROCESS_PRESETS[0].prompt)}</textarea>
          <button type="button" class="rt-primary-btn" id="rt-fb-compile">Compile &rarr;</button>
        </div>
        <div id="rt-fb-result">${renderResultHtml(activeWf)}</div>
      </section>

      <div class="rt-fb-grid">
        <section class="rt-fb-card">
          <div class="rt-kicker">EXPERIENCE &amp; EDUCATION</div>
          <h2>Track Record</h2>
          <div class="rt-fb-list">
            ${MAGNUS_PROFILE.experience
              .map(
                (e) => `
              <div class="rt-fb-item">
                <div class="rt-fb-item-head"><strong>${escapeHtml(e.role)} &middot; ${escapeHtml(e.company)}</strong><span>${escapeHtml(e.period)}</span></div>
                <p>${escapeHtml(e.summary)}</p>
              </div>`
              )
              .join('')}
            <div class="rt-fb-item">
              <div class="rt-fb-item-head"><strong>${escapeHtml(MAGNUS_PROFILE.education.degree)}</strong><span>${escapeHtml(MAGNUS_PROFILE.education.school)}</span></div>
              <p>${escapeHtml(MAGNUS_PROFILE.education.thesis)}</p>
            </div>
          </div>
        </section>

        <section class="rt-fb-card">
          <div class="rt-kicker">WHAT I BUILD</div>
          <h2>Projects &amp; AI Learning Games</h2>
          <div class="rt-fb-list">
            ${PROJECT_CASES.map(
              (p) => `
              <div class="rt-fb-item">
                <div class="rt-fb-item-head">
                  <strong>${escapeHtml(p.title)}</strong>
                  <span>${escapeHtml(p.status)}</span>
                </div>
                <p>${escapeHtml(p.summary)}</p>
                ${
                  p.url
                    ? `<a class="rt-fb-link" href="${p.url}" target="_blank" rel="noopener noreferrer">${escapeHtml(p.urlLabel || p.url)} &nearr;</a>`
                    : ''
                }
              </div>`
            ).join('')}
          </div>
        </section>
      </div>

      <footer class="rt-fb-footer">
        <a href="mailto:${MAGNUS_PROFILE.email}">${escapeHtml(MAGNUS_PROFILE.email)}</a>
        <span>&middot;</span>
        <a href="${MAGNUS_PROFILE.linkedin}" target="_blank" rel="noopener noreferrer">LinkedIn &nearr;</a>
        <span>&middot;</span>
        <a href="${MAGNUS_PROFILE.learnUrl}" target="_blank" rel="noopener noreferrer">learn.magnusrasmussen.dk &nearr;</a>
      </footer>
    </div>
  `;

  const inputEl = root.querySelector<HTMLTextAreaElement>('#rt-fb-input')!;
  const compileBtn = root.querySelector<HTMLButtonElement>('#rt-fb-compile')!;
  const resultEl = root.querySelector<HTMLElement>('#rt-fb-result')!;

  const runCompile = () => {
    const prompt = inputEl.value.trim() || PROCESS_PRESETS[0].prompt;
    activeWf = compileBoringProcess(prompt);
    resultEl.innerHTML = renderResultHtml(activeWf);
  };

  compileBtn.addEventListener('click', runCompile);
  root.querySelectorAll<HTMLButtonElement>('[data-fb-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.fbPreset);
      const preset = PROCESS_PRESETS[idx];
      if (!preset) return;
      inputEl.value = preset.prompt;
      runCompile();
    });
  });
}
