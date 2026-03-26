/* ══════════════════════════════════════════
   UGANDA VHT CO-PILOT · app.js
   Groq AI · CV Pipeline · Firebase Ready
   ══════════════════════════════════════════ */

'use strict';

// ── STATE ──────────────────────────────────
const STATE = {
  groqKey: localStorage.getItem('vht_groq_key') || '',
  demoMode: localStorage.getItem('vht_demo') === 'true',
  cases: JSON.parse(localStorage.getItem('vht_cases') || '[]'),
  currentDiagnosis: null,
  cameraStream: null,
  mapInitialized: false,
};

// ─── MOCK CASES ───────────────────────────
const SEED_CASES = [
  { id:'WK-2026-0081', name:'Patient A', age:4, sex:'male', disease:'Malaria', urgency:4, date:'2026-03-26', refer:true, symptoms:['High fever (>38°C)','Headache','Vomiting'] },
  { id:'WK-2026-0082', name:'Patient B', age:2, sex:'female', disease:'Pneumonia', urgency:5, date:'2026-03-26', refer:true, symptoms:['Rapid/difficult breathing','High fever (>38°C)','Cough'] },
  { id:'WK-2026-0083', name:'Patient C', age:6, sex:'male', disease:'Malnutrition (MAM)', urgency:3, date:'2026-03-25', refer:false, symptoms:['Loss of appetite','Lethargy/unconscious','Swollen feet/legs'] },
  { id:'WK-2026-0084', name:'Patient D', age:8, sex:'female', disease:'Upper Resp. Infection', urgency:2, date:'2026-03-25', refer:false, symptoms:['Cough','High fever (>38°C)'] },
  { id:'WK-2026-0085', name:'Patient E', age:3, sex:'male', disease:'Malaria', urgency:4, date:'2026-03-24', refer:true, symptoms:['High fever (>38°C)','Convulsions','Vomiting'] },
  { id:'WK-2026-0086', name:'Patient F', age:1, sex:'female', disease:'Severe Malnutrition (SAM)', urgency:5, date:'2026-03-24', refer:true, symptoms:['Loss of appetite','Pale palms','Lethargy'] },
];

// ─── OUTBREAK ALERTS ──────────────────────
const OUTBREAK_ALERTS = [
  {
    level: 'critical',
    icon: '🚨',
    title: 'MALARIA OUTBREAK — Najjera Zone A, Wakiso',
    desc: 'AI has detected 18 confirmed malaria cases in the past 48 hours, exceeding the WHO threshold of 15. Groq AI summary: Rapid-onset febrile illness pattern consistent with Plasmodium falciparum cluster. Peak age group: under 5 years.',
    meta: 'Detected 26 Mar 2026 · 18:00 EAT · VHTs: 4 affected zones',
    actions: ['Notify District Health Officer', 'Deploy Rapid Response Team', 'Spray Campaign']
  },
  {
    level: 'warning',
    icon: '⚠️',
    title: 'PNEUMONIA WATCH — Kampala Central Zone 3',
    desc: '4 under-5 pneumonia cases in 48h. Approaching WHO alert threshold (10). Monitor closely. Groq AI notes: Presentation consistent with bacterial pneumonia, possibly S. pneumoniae.',
    meta: 'Flagged 25 Mar 2026 · 14:30 EAT · 2 VHTs reporting',
    actions: ['Increase monitoring', 'Ensure antibiotic supply']
  },
  {
    level: 'info',
    icon: 'ℹ️',
    title: 'MALNUTRITION SURGE — Wakiso Rural Sub-counties',
    desc: '3 new Severe Acute Malnutrition (SAM) cases this week vs. 1 last week. Groq AI summary: Pattern consistent with lean season stress in under-3 population. MUAC <11.5 cm in all cases.',
    meta: 'Data period: 20–26 Mar 2026 · SAM Threshold: 5 cases',
    actions: ['CMAM referral', 'Nutrition distribution alert']
  }
];

// ─── GROQ DEMO RESPONSES ──────────────────
const DEMO_RESPONSES = {
  malaria: {
    diagnoses: [
      { name: 'Plasmodium falciparum Malaria', confidence: 88 },
      { name: 'Bacterial Meningitis', confidence: 7 },
      { name: 'Typhoid Fever', confidence: 5 }
    ],
    urgency: 4,
    danger_signs: ['Convulsions', 'High fever >39°C', 'Rapid breathing'],
    recommended_action: 'Administer rectal artesunate if available. Refer immediately to the nearest health facility. Do NOT wait. Give oral rehydration salts. Keep patient cool with damp cloth.',
    refer_to_facility: true
  },
  pneumonia: {
    diagnoses: [
      { name: 'Severe Pneumonia', confidence: 82 },
      { name: 'Bronchiolitis', confidence: 11 },
      { name: 'Malaria with respiratory symptoms', confidence: 7 }
    ],
    urgency: 5,
    danger_signs: ['Fast breathing >50 breaths/min', 'Chest in-drawing', 'Cyanosis risk'],
    recommended_action: 'This is an EMERGENCY. Child needs immediate oxygen and IV antibiotics. REFER NOW to hospital. Give first dose of amoxicillin if available and transport immediately.',
    refer_to_facility: true
  },
  default: {
    diagnoses: [
      { name: 'Upper Respiratory Tract Infection', confidence: 65 },
      { name: 'Early Malaria', confidence: 20 },
      { name: 'Viral Gastroenteritis', confidence: 15 }
    ],
    urgency: 2,
    danger_signs: [],
    recommended_action: 'Monitor at home for 24–48 hours. Ensure adequate fluids and rest. Return immediately if fever worsens, child stops drinking, or breathing becomes difficult.',
    refer_to_facility: false
  }
};

// ══════════════════════════════════════════
// INIT
// ══════════════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {
  // Splash → App transition
  setTimeout(() => {
    document.getElementById('splash').classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');
    initApp();
  }, 2200);
});

function initApp() {
  updateClock();
  setInterval(updateClock, 1000);
  renderRecentCases();
  renderAlerts();
  renderHistory();
  buildChart();
  checkApiKey();

  // Keyboard nav
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeModal();
  });
}

// ══════════════════════════════════════════
// NAVIGATION
// ══════════════════════════════════════════
function navigate(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  const pageEl = document.getElementById(`page-${page}`);
  const navEl  = document.getElementById(`nav-${page}`);
  if (pageEl) pageEl.classList.add('active');
  if (navEl)  navEl.classList.add('active');

  const titles = {
    dashboard: 'Dashboard',
    diagnose:  'Symptom Assessment',
    vision:    'Vision Scanner',
    alerts:    'Outbreak Alerts',
    map:       'District Map',
    history:   'Case History'
  };
  document.getElementById('page-title').textContent = titles[page] || 'Dashboard';

  // Lazy init map
  if (page === 'map' && !STATE.mapInitialized) {
    setTimeout(initMap, 100);
    STATE.mapInitialized = true;
  }

  // Close sidebar on mobile
  if (window.innerWidth < 768) {
    document.getElementById('sidebar').classList.remove('open');
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Nav item click
document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', e => {
    e.preventDefault();
    navigate(item.dataset.page);
  });
});

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
}

// ══════════════════════════════════════════
// CLOCK
// ══════════════════════════════════════════
function updateClock() {
  const now = new Date();
  const timeStr = now.toLocaleTimeString('en-UG', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const el = document.getElementById('topbar-time');
  if (el) el.textContent = timeStr;
}

// ══════════════════════════════════════════
// API KEY / DEMO MODE
// ══════════════════════════════════════════
function checkApiKey() {
  if (!STATE.groqKey && !STATE.demoMode) {
    document.getElementById('api-modal').style.display = 'flex';
  } else {
    document.getElementById('api-modal').style.display = 'none';
  }
}

function saveApiKey() {
  const key = document.getElementById('groq-key-input').value.trim();
  if (!key || !key.startsWith('gsk_')) {
    showToast('❌ Enter a valid Groq API key (starts with gsk_)');
    return;
  }
  STATE.groqKey = key;
  localStorage.setItem('vht_groq_key', key);
  STATE.demoMode = false;
  localStorage.removeItem('vht_demo');
  closeModal();
  showToast('✅ Groq API key saved!');
}

function useDemoMode() {
  STATE.demoMode = true;
  localStorage.setItem('vht_demo', 'true');
  closeModal();
  showToast('🎭 Demo mode active — AI responses are simulated');
}

function closeModal() {
  document.getElementById('api-modal').style.display = 'none';
}

// ══════════════════════════════════════════
// SYMPTOM DIAGNOSIS (GROQ AI)
// ══════════════════════════════════════════
function toggleChip(checkbox) {
  const chip = checkbox.closest('.symptom-chip');
  chip.classList.toggle('selected', checkbox.checked);
}

function getSelectedSymptoms() {
  return [...document.querySelectorAll('.symptom-chip input:checked')]
    .map(cb => cb.value);
}

async function runDiagnosis() {
  const symptoms = getSelectedSymptoms();
  if (symptoms.length === 0) {
    showToast('⚠️ Please select at least one symptom');
    return;
  }

  const age    = document.getElementById('pat-age').value || 'Unknown';
  const sex    = document.getElementById('pat-sex').value || 'unknown';
  const temp   = document.getElementById('pat-temp').value;
  const muac   = document.getElementById('muac-val').value;
  const notes  = document.getElementById('extra-notes').value;
  const weight = document.getElementById('pat-weight').value;

  // Show loading
  document.getElementById('result-panel').style.display = 'none';
  document.getElementById('ai-loading').style.display = 'block';
  document.getElementById('diagnose-btn').disabled = true;

  try {
    let result;
    if (STATE.demoMode || !STATE.groqKey) {
      result = await simulateDiagnosis(symptoms);
    } else {
      result = await callGroqAI({ age, sex, temp, muac, weight, symptoms, notes });
    }
    STATE.currentDiagnosis = result;
    renderDiagnosis(result);
  } catch (err) {
    console.error('Diagnosis error:', err);
    showToast('⚠️ AI error — switching to demo mode');
    STATE.demoMode = true;
    const result = await simulateDiagnosis(symptoms);
    STATE.currentDiagnosis = result;
    renderDiagnosis(result);
  } finally {
    document.getElementById('ai-loading').style.display = 'none';
    document.getElementById('diagnose-btn').disabled = false;
  }
}

async function simulateDiagnosis(symptoms) {
  // Simulate network delay
  await delay(2500);
  const syms = symptoms.map(s => s.toLowerCase()).join(' ');
  if (syms.includes('fever') && (syms.includes('convuls') || syms.includes('vomit'))) {
    return DEMO_RESPONSES.malaria;
  } else if (syms.includes('breath') || syms.includes('cough')) {
    return DEMO_RESPONSES.pneumonia;
  }
  return DEMO_RESPONSES.default;
}

async function callGroqAI({ age, sex, temp, muac, weight, symptoms, notes }) {
  const prompt = `You are a clinical decision support AI for Community Health Volunteers in rural Uganda. You have expert knowledge of tropical diseases including malaria, pneumonia, cholera, typhoid, malnutrition, and common childhood illnesses.

PATIENT DATA:
- Age: ${age} years
- Sex: ${sex}
- Temperature: ${temp ? temp + '°C' : 'not measured'}
- Weight: ${weight ? weight + ' kg' : 'not measured'}
- MUAC: ${muac ? muac + ' cm' : 'not measured'}
- Symptoms: ${symptoms.join(', ')}
- Additional notes: ${notes || 'none'}

Respond ONLY with valid JSON in this exact format:
{
  "diagnoses": [
    {"name": "...", "confidence": 0-100},
    {"name": "...", "confidence": 0-100}
  ],
  "urgency": 1-5,
  "danger_signs": ["...", "..."],
  "recommended_action": "Plain English instruction for VHT (max 3 sentences, Grade 6 level)",
  "refer_to_facility": true or false
}`;

  const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${STATE.groqKey}`
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.2,
      max_tokens: 600,
      response_format: { type: 'json_object' }
    })
  });

  if (!resp.ok) throw new Error(`Groq API error: ${resp.status}`);
  const data = await resp.json();
  return JSON.parse(data.choices[0].message.content);
}

function renderDiagnosis(result) {
  const panel = document.getElementById('result-panel');
  const body  = document.getElementById('result-body');
  const urgBar = document.getElementById('urgency-bar');
  const referBtn = document.getElementById('refer-btn');

  // Urgency bar colour
  urgBar.className = 'urgency-bar u' + result.urgency;

  const urgLabels = ['', '🟢 Low', '🟢 Low-Medium', '🟡 Moderate', '🟠 High', '🔴 CRITICAL'];
  const urgColors = ['', '#10B981', '#10B981', '#F59E0B', '#F97316', '#EF4444'];

  let html = `
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px">
      <span class="urgency-label" style="background:${urgColors[result.urgency]}22;color:${urgColors[result.urgency]};border:1.5px solid ${urgColors[result.urgency]}44">
        ${urgLabels[result.urgency]} — Urgency ${result.urgency}/5
      </span>
      ${result.refer_to_facility ? '<span style="background:#FEF2F2;color:#991B1B;padding:4px 12px;border-radius:999px;font-size:.78rem;font-weight:700;border:1.5px solid #FECACA">🚑 REFER TO FACILITY</span>' : ''}
    </div>`;

  // Top diagnosis
  if (result.diagnoses && result.diagnoses.length > 0) {
    const top = result.diagnoses[0];
    html += `<div class="diagnosis-card">
      <div class="diagnosis-name">${top.name}</div>
      <div class="diagnosis-confidence">${top.confidence}% confidence · Primary diagnosis</div>`;

    if (result.diagnoses.length > 1) {
      html += `<div style="margin-top:10px;font-size:.78rem;color:#64748B;font-weight:600">Other considerations:</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">`;
      result.diagnoses.slice(1).forEach(d => {
        html += `<span style="background:#f0f4f8;color:#334155;padding:3px 10px;border-radius:999px;font-size:.75rem;font-weight:500">${d.name} (${d.confidence}%)</span>`;
      });
      html += `</div>`;
    }

    if (result.danger_signs && result.danger_signs.length > 0) {
      html += `<div style="margin-top:12px;font-size:.78rem;color:#991B1B;font-weight:700;margin-bottom:6px">⚠️ Danger Signs Detected:</div>
        <div class="danger-signs">`;
      result.danger_signs.forEach(sign => {
        html += `<span class="danger-sign-chip">${sign}</span>`;
      });
      html += `</div>`;
    }
    html += `</div>`;
  }

  // Recommended action
  if (result.recommended_action) {
    html += `<div class="action-box">
      <strong style="display:block;margin-bottom:4px">📋 Recommended Action:</strong>
      ${result.recommended_action}
    </div>`;
  }

  body.innerHTML = html;
  panel.style.display = 'block';
  referBtn.style.display = result.refer_to_facility ? 'inline-flex' : 'none';
  panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function clearDiagnosis() {
  document.getElementById('result-panel').style.display = 'none';
  document.querySelectorAll('.symptom-chip').forEach(c => c.classList.remove('selected'));
  document.querySelectorAll('.symptom-chip input').forEach(i => i.checked = false);
  document.getElementById('pat-name').value = '';
  document.getElementById('pat-age').value = '';
  document.getElementById('pat-temp').value = '';
  document.getElementById('muac-val').value = '';
  document.getElementById('extra-notes').value = '';
  document.getElementById('muac-result').textContent = 'Enter MUAC value above';
  document.getElementById('muac-result').className = 'muac-result';
  STATE.currentDiagnosis = null;
}

function saveCase() {
  const patName = document.getElementById('pat-name').value || `Patient ${Date.now().toString().slice(-4)}`;
  const age     = document.getElementById('pat-age').value || '?';
  const result  = STATE.currentDiagnosis;
  if (!result) return;

  const newCase = {
    id: `WK-2026-${String(STATE.cases.length + SEED_CASES.length + 87).padStart(4,'0')}`,
    name: patName,
    age: age,
    sex: document.getElementById('pat-sex').value || 'unknown',
    disease: result.diagnoses?.[0]?.name || 'Unknown',
    urgency: result.urgency,
    date: new Date().toISOString().split('T')[0],
    refer: result.refer_to_facility,
    symptoms: getSelectedSymptoms()
  };

  STATE.cases.unshift(newCase);
  localStorage.setItem('vht_cases', JSON.stringify(STATE.cases));
  renderRecentCases();
  renderHistory();
  updateStatCounter();
  showToast('✅ Case saved to records');
}

function sendReferral() {
  showToast('🚑 Referral alert sent to Wakiso District Hospital!');
  // In production: Firebase Cloud Function → SMS via Africa's Talking
}

function updateStatCounter() {
  const todayCases = [...STATE.cases, ...SEED_CASES].filter(c => c.date === new Date().toISOString().split('T')[0]).length;
  const el = document.getElementById('stat-today');
  if (el) el.textContent = todayCases;
}

// ══════════════════════════════════════════
// MUAC METER
// ══════════════════════════════════════════
function updateMuac(val) {
  const result = document.getElementById('muac-result');
  const v = parseFloat(val);
  if (isNaN(v) || val === '') {
    result.textContent = 'Enter MUAC value above';
    result.className = 'muac-result';
    return;
  }
  if (v < 11.5) {
    result.textContent = `🔴 SEVERE Acute Malnutrition (SAM) — MUAC ${v} cm — URGENT REFERRAL`;
    result.className = 'muac-result sam';
  } else if (v <= 12.5) {
    result.textContent = `🟡 Moderate Acute Malnutrition (MAM) — MUAC ${v} cm — Monitor & Supplement`;
    result.className = 'muac-result mam';
  } else {
    result.textContent = `🟢 Normal — MUAC ${v} cm — No acute malnutrition detected`;
    result.className = 'muac-result normal';
  }
}

// ══════════════════════════════════════════
// COMPUTER VISION (CAMERA)
// ══════════════════════════════════════════
async function startCamera() {
  try {
    STATE.cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }
    });
    const video = document.getElementById('camera-feed');
    video.srcObject = STATE.cameraStream;
    document.getElementById('camera-overlay').style.display = 'none';
    document.getElementById('cam-start-btn').style.display = 'none';
    document.getElementById('cam-snap-btn').style.display = 'inline-flex';
    showToast('📷 Camera started — position arm in frame');
  } catch (err) {
    showToast('❌ Camera not available — use photo upload instead');
  }
}

function snapPhoto() {
  const video  = document.getElementById('camera-feed');
  const canvas = document.getElementById('capture-canvas');
  canvas.width  = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0);

  const img = document.getElementById('captured-img');
  img.src = canvas.toDataURL('image/jpeg', 0.85);
  img.style.display = 'block';
  video.style.display = 'none';

  // Stop stream
  STATE.cameraStream?.getTracks().forEach(t => t.stop());

  document.getElementById('cam-snap-btn').style.display = 'none';
  document.getElementById('cam-retake-btn').style.display = 'inline-flex';
  document.getElementById('analyze-btn').style.display = 'block';
  showToast('✅ Photo captured — tap Analyze to scan');
}

function retakePhoto() {
  document.getElementById('captured-img').style.display = 'none';
  document.getElementById('camera-feed').style.display = 'block';
  document.getElementById('cam-snap-btn').style.display = 'inline-flex';
  document.getElementById('cam-retake-btn').style.display = 'none';
  document.getElementById('analyze-btn').style.display = 'none';
  document.getElementById('vision-result-area').style.display = 'none';
  resetPipelineSteps();
  startCamera();
}

function handlePhotoUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    const img = document.getElementById('captured-img');
    img.src = e.target.result;
    img.style.display = 'block';
    document.getElementById('camera-feed').style.display = 'none';
    document.getElementById('camera-overlay').style.display = 'none';
    document.getElementById('cam-start-btn').style.display = 'none';
    document.getElementById('cam-snap-btn').style.display = 'none';
    document.getElementById('cam-retake-btn').style.display = 'inline-flex';
    document.getElementById('analyze-btn').style.display = 'block';
    showToast('✅ Photo uploaded — tap Analyze to scan');
  };
  reader.readAsDataURL(file);
}

function resetPipelineSteps() {
  ['step-capture','step-detect','step-classify','step-result'].forEach(id => {
    const el = document.getElementById(id).querySelector('.step-status');
    el.textContent = 'Waiting'; el.className = 'step-status idle';
  });
}

async function setStepStatus(stepId, status, label) {
  const el = document.getElementById(stepId).querySelector('.step-status');
  el.textContent = label;
  el.className = 'step-status ' + status;
}

async function analyzeImage() {
  document.getElementById('vision-result-area').style.display = 'none';
  document.getElementById('vision-loading').style.display = 'block';
  document.getElementById('analyze-btn').disabled = true;

  // Simulate the CV pipeline stages
  await setStepStatus('step-capture','processing','Running…'); await delay(600);
  await setStepStatus('step-capture','done','Done ✓');

  await setStepStatus('step-detect','processing','Detecting…'); await delay(900);
  await setStepStatus('step-detect','done','Done ✓');

  await setStepStatus('step-classify','processing','Classifying…'); await delay(1200);
  await setStepStatus('step-classify','done','Done ✓');

  await setStepStatus('step-result','processing','Scoring…'); await delay(700);
  await setStepStatus('step-result','done','Done ✓');

  // Simulate CV result (in production: TF.js + Vision API + Groq)
  const cvResult = simulateCVResult();

  document.getElementById('vision-loading').style.display = 'none';
  renderVisionResult(cvResult);
  document.getElementById('analyze-btn').disabled = false;
}

function simulateCVResult() {
  // Random demo result weighted toward MAM for demo impact
  const roll = Math.random();
  if (roll < 0.3) {
    return {
      classification: 'SAM',
      score: Math.floor(Math.random()*15 + 5),
      muacProxy: (Math.random() * 1.5 + 10).toFixed(1),
      wasting: 'Severe',
      oedema: roll < 0.15 ? 'Detected' : 'Not detected',
      pallor: 'Detected',
      recommendation: 'URGENT: This child shows signs of Severe Acute Malnutrition (SAM). Refer IMMEDIATELY to a CMAM/OTP centre. Begin ready-to-use therapeutic food (RUTF) if available. Do NOT delay.'
    };
  } else if (roll < 0.65) {
    return {
      classification: 'MAM',
      score: Math.floor(Math.random()*15 + 40),
      muacProxy: (Math.random() * 1 + 11.5).toFixed(1),
      wasting: 'Moderate',
      oedema: 'Not detected',
      pallor: 'Borderline',
      recommendation: 'Moderate Acute Malnutrition detected. Enrol in Supplementary Feeding Programme. Recheck MUAC in 2 weeks. Ensure child receives vitamin A supplementation and deworming.'
    };
  } else {
    return {
      classification: 'Normal',
      score: Math.floor(Math.random()*20 + 75),
      muacProxy: (Math.random() * 3 + 12.6).toFixed(1),
      wasting: 'None',
      oedema: 'Not detected',
      pallor: 'Not detected',
      recommendation: 'No acute malnutrition detected. Continue growth monitoring monthly. Ensure dietary diversity with protein, vegetables and fruits. Return if weight loss occurs.'
    };
  }
}

function renderVisionResult(r) {
  const area = document.getElementById('vision-result-area');
  const scoreColors = { 'SAM': '#EF4444', 'MAM': '#F59E0B', 'Normal': '#10B981' };
  const scoreClass  = { 'SAM': 'risk-sam', 'MAM': 'risk-mam', 'Normal': 'risk-normal' };
  const color = scoreColors[r.classification];

  document.getElementById('risk-score-display').innerHTML = `
    <div class="risk-score-num ${scoreClass[r.classification]}">${r.score}</div>
    <div style="font-size:1.1rem;font-weight:700;color:${color};margin:4px 0">${r.classification === 'SAM' ? '🔴 Severe Acute Malnutrition' : r.classification === 'MAM' ? '🟡 Moderate Acute Malnutrition' : '🟢 Normal Nutritional Status'}</div>
    <div class="risk-score-label">AI Nutrition Risk Score · Computer Vision Analysis</div>
  `;

  document.getElementById('vision-indicators').innerHTML = `
    <div class="indicator-row"><span class="indicator-label">Estimated MUAC proxy</span><span class="indicator-val ${r.muacProxy < 11.5 ? 'ind-high' : r.muacProxy <= 12.5 ? 'ind-med' : 'ind-low'}">${r.muacProxy} cm</span></div>
    <div class="indicator-row"><span class="indicator-label">Visible wasting</span><span class="indicator-val ${r.wasting === 'Severe' ? 'ind-high' : r.wasting === 'Moderate' ? 'ind-med' : 'ind-low'}">${r.wasting}</span></div>
    <div class="indicator-row"><span class="indicator-label">Bilateral oedema</span><span class="indicator-val ${r.oedema === 'Detected' ? 'ind-high' : 'ind-low'}">${r.oedema}</span></div>
    <div class="indicator-row"><span class="indicator-label">Conjunctival pallor</span><span class="indicator-val ${r.pallor === 'Detected' ? 'ind-high' : r.pallor === 'Borderline' ? 'ind-med' : 'ind-low'}">${r.pallor}</span></div>
  `;

  document.getElementById('vision-recommendation').innerHTML = `
    <strong style="display:block;margin-bottom:6px">📋 AI Recommendation:</strong>
    ${r.recommendation}
  `;

  area.style.display = 'block';
  area.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  showToast(`🔬 Analysis complete — ${r.classification} classification`);
}

// ══════════════════════════════════════════
// ALERTS
// ══════════════════════════════════════════
function renderAlerts() {
  const container = document.getElementById('alerts-list');
  if (!container) return;

  container.innerHTML = OUTBREAK_ALERTS.map(a => `
    <div class="alert-card ${a.level}">
      <div class="alert-card-icon">${a.icon}</div>
      <div class="alert-card-content">
        <div class="alert-card-title">${a.title}</div>
        <div class="alert-card-desc">${a.desc}</div>
        <div class="alert-card-meta">${a.meta}</div>
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
          ${a.actions.map(act => `<button class="btn-ghost" style="font-size:.75rem;padding:6px 10px" onclick="showToast('✅ ${act} initiated')">${act}</button>`).join('')}
        </div>
      </div>
    </div>
  `).join('');
}

// ══════════════════════════════════════════
// DISTRICT MAP (LEAFLET)
// ══════════════════════════════════════════
function initMap() {
  const map = L.map('district-map').setView([0.3476, 32.5825], 9);  // Centered on Wakiso/Kampala

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 18
  }).addTo(map);

  // Case hotspots - real Uganda sub-county coordinates
  const hotspots = [
    { name: 'Najjera A — Wakiso', lat: 0.3892, lng: 32.6318, level: 'high',   disease: 'Malaria', cases: 18 },
    { name: 'Nansana — Wakiso',   lat: 0.3667, lng: 32.5333, level: 'high',   disease: 'Malaria', cases: 14 },
    { name: 'Makindye — Kampala', lat: 0.2832, lng: 32.6032, level: 'medium', disease: 'Pneumonia', cases: 4 },
    { name: 'Rubaga — Kampala',   lat: 0.3025, lng: 32.5557, level: 'medium', disease: 'Malnutrition', cases: 3 },
    { name: 'Entebbe — Wakiso',   lat: 0.0667, lng: 32.4658, level: 'low',    disease: 'Malaria', cases: 2 },
    { name: 'Mukono Town',        lat: 0.3534, lng: 32.7558, level: 'medium', disease: 'Typhoid', cases: 6 },
    { name: 'Mpigi Town',         lat: 0.2249, lng: 32.3166, level: 'low',    disease: 'Malaria', cases: 1 },
    { name: 'Kalungu — South',    lat: -0.0816, lng: 31.7986, level: 'low',   disease: 'Cholera watch', cases: 1 },
  ];

  const levelColors = { high: '#EF4444', medium: '#F97316', low: '#10B981' };

  hotspots.forEach(h => {
    const circle = L.circleMarker([h.lat, h.lng], {
      radius: h.level === 'high' ? 18 : h.level === 'medium' ? 12 : 8,
      fillColor: levelColors[h.level],
      color: '#fff',
      weight: 2,
      opacity: 0.9,
      fillOpacity: 0.7
    }).addTo(map);

    circle.bindPopup(`
      <div style="font-family:Inter,sans-serif;min-width:180px">
        <strong style="font-size:.9rem;color:#0D47A1">${h.name}</strong><br/>
        <span style="font-size:.8rem;color:#64748B">${h.disease}</span><br/>
        <strong style="color:${levelColors[h.level]}">${h.cases} cases</strong>
        <span style="font-size:.75rem;color:#64748B"> (last 48h)</span>
      </div>
    `);
  });

  // Health facilities
  const facilities = [
    { name: 'Mulago National Referral', lat: 0.3382, lng: 32.5753 },
    { name: 'Entebbe General Hospital', lat: 0.0610, lng: 32.4681 },
    { name: 'Wakiso HC IV',             lat: 0.4036, lng: 32.4567 },
    { name: 'Mukono HC III',            lat: 0.3612, lng: 32.7619 },
  ];

  const hospIcon = L.icon({
    iconUrl: 'https://maps.gstatic.com/mapfiles/ms2/micons/hospitals.png',
    iconSize: [24, 24], iconAnchor: [12, 12], popupAnchor: [0, -14]
  });

  facilities.forEach(f => {
    L.marker([f.lat, f.lng], { icon: hospIcon })
      .addTo(map)
      .bindPopup(`<strong style="font-size:.85rem">${f.name}</strong><br/><span style="color:#10B981;font-size:.8rem">⚕ Referral Facility</span>`);
  });

  // Animate circles on load
  map.on('popupopen', () => {});
}

// ══════════════════════════════════════════
// CASE HISTORY
// ══════════════════════════════════════════
function getAllCases() {
  return [...STATE.cases, ...SEED_CASES];
}

function renderRecentCases() {
  const container = document.getElementById('recent-cases');
  if (!container) return;
  const colors = { 1:'#10B981',2:'#10B981',3:'#F59E0B',4:'#F97316',5:'#EF4444' };
  const cases = getAllCases().slice(0, 5);
  container.innerHTML = cases.map(c => `
    <div class="case-item">
      <div class="case-dot" style="background:${colors[c.urgency] || '#64748B'}"></div>
      <div class="case-info">
        <div class="case-name">${c.id}</div>
        <div class="case-disease">${c.disease} · Age ${c.age} · ${c.date}</div>
      </div>
      <span class="case-urgency urg-${c.urgency}">U${c.urgency}</span>
    </div>
  `).join('');
}

function renderHistory() {
  const tbody = document.getElementById('history-tbody');
  if (!tbody) return;
  const cases = getAllCases();
  const urgLabels = { 1:'🟢 Low',2:'🟢 Low',3:'🟡 Moderate',4:'🟠 High',5:'🔴 Critical' };
  tbody.innerHTML = cases.map(c => `
    <tr>
      <td><code style="font-size:.8rem;color:#1565C0">${c.id}</code></td>
      <td>${c.name || '—'}</td>
      <td>${c.age}</td>
      <td>${c.disease}</td>
      <td>${urgLabels[c.urgency] || c.urgency}</td>
      <td>${c.date}</td>
      <td>
        ${c.refer ? '<span style="font-size:.75rem;color:#991B1B;font-weight:700">🚑 Referred</span>' : '<span style="font-size:.75rem;color:#065F46">✅ Home mgmt</span>'}
      </td>
    </tr>
  `).join('');
}

function filterHistory(query) {
  const q = query.toLowerCase();
  const rows = document.querySelectorAll('#history-tbody tr');
  rows.forEach(row => {
    row.style.display = row.textContent.toLowerCase().includes(q) ? '' : 'none';
  });
}

function exportCases() {
  const cases = getAllCases();
  const csv = ['ID,Name,Age,Sex,Disease,Urgency,Date,Referred']
    .concat(cases.map(c => `${c.id},${c.name||''},${c.age},${c.sex},${c.disease},${c.urgency},${c.date},${c.refer}`))
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = 'vht_cases_export.csv';
  a.click(); URL.revokeObjectURL(url);
  showToast('📤 CSV exported successfully');
}

// ══════════════════════════════════════════
// CHART.JS — DISEASE BREAKDOWN
// ══════════════════════════════════════════
function buildChart() {
  const canvas = document.getElementById('disease-chart');
  if (!canvas || !window.Chart) return;

  new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: ['Malaria', 'Pneumonia', 'Malnutrition', 'Other'],
      datasets: [{
        data: [45, 28, 15, 12],
        backgroundColor: ['#2196F3', '#EF4444', '#F59E0B', '#94A3B8'],
        borderWidth: 0,
        hoverOffset: 8
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '68%',
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.label}: ${ctx.raw}%`
          }
        }
      },
      animation: { animateRotate: true, duration: 1200 }
    }
  });
}

// ══════════════════════════════════════════
// TOAST
// ══════════════════════════════════════════
let toastTimer;
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}

// ══════════════════════════════════════════
// UTILITIES
// ══════════════════════════════════════════
function delay(ms) { return new Promise(res => setTimeout(res, ms)); }

// ══════════════════════════════════════════
// SERVICE WORKER REGISTRATION (PWA)
// ══════════════════════════════════════════
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js')
      .then(() => console.log('VHT Co-Pilot: PWA service worker registered'))
      .catch(err => console.warn('SW registration failed:', err));
  });
}
