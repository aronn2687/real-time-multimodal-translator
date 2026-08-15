function getAuthHeaders(isFormData = false) {
    const token = localStorage.getItem('token');
    const h = { 'Authorization': `Bearer ${token}` };
    if (!isFormData) h['Content-Type'] = 'application/json';
    return h;
}

let API_URL = `http://${window.location.hostname || '127.0.0.1'}:8000/api`;
try {
    if (typeof import_meta !== 'undefined' && import_meta.env && import_meta.env.VITE_API_BASE) {
        API_URL = import_meta.env.VITE_API_BASE;
    }
} catch (e) {}

// UI Elements
const authView = document.getElementById('auth-view');
const appView = document.getElementById('app-view');
const loginView = document.getElementById('login-view');
const registerView = document.getElementById('register-view');
const usernameInput = document.getElementById('username');
const passwordInput = document.getElementById('password');
const primaryBtn = document.getElementById('primary-btn');
const showRegisterBtn = document.getElementById('show-register-btn');
const showLoginBtn = document.getElementById('show-login-btn');
const registerEmailInput = document.getElementById('register-email');
const registerUsernameInput = document.getElementById('register-username');
const registerPasswordInput = document.getElementById('register-password');
const registerConfirmPasswordInput = document.getElementById('register-confirm-password');
const registerBtn = document.getElementById('register-btn');
const loginStatus = document.getElementById('login-status');
const registerStatus = document.getElementById('register-status');
const logoutBtn = document.getElementById('logout-btn');

// Animation Element
const morphingText = document.getElementById('morphing-text');

// Mode Switcher
const modeTextBtn = document.getElementById('mode-text');
const modeVoiceBtn = document.getElementById('mode-voice');
const textModeArea = document.getElementById('text-mode-area');
const voiceModeArea = document.getElementById('voice-mode-area');
const docModeArea = document.getElementById('doc-mode-area');
const evalModeArea = document.getElementById('eval-mode-area');
const modeDocBtn = document.getElementById('mode-doc');
const modeEvalBtn = document.getElementById('mode-eval');

// Profile Elements
const translatorPanel = document.getElementById('translator-panel');
const profilePanel = document.getElementById('profile-panel');
const profileBtn = document.getElementById('profile-btn');
const saveProfileBtn = document.getElementById('save-profile-btn');
const profUsername = document.getElementById('prof-username');
const profEmail = document.getElementById('prof-email');
const profBio = document.getElementById('prof-bio');
const profDefaultLang = document.getElementById('prof-default-lang');
const profTheme = document.getElementById('prof-theme');
const profAiProvider = document.getElementById('prof-ai-provider');
const profileStatus = document.getElementById('profile-status');
const mainHeader = document.querySelector('.header');
const appNavHeader = document.querySelector('.app-header');
const backToAppBtn = document.getElementById('back-to-app-btn');
const welcomeUsername = document.getElementById('welcome-username');
const welcomeHeader = document.getElementById('welcome-header');
const welcomeGreeting = document.getElementById('welcome-greeting');

// Text Mode Elements
const inputText = document.getElementById('input-text');
const translateTextBtn = document.getElementById('translate-text-btn');
const translatedText = document.getElementById('translated-text');

// Voice Mode Elements
const micBtn = document.getElementById('mic-btn');
const micStatus = document.getElementById('mic-status');
const transcriptionResult = document.getElementById('transcription-result');
const voiceTranslatedResult = document.getElementById('voice-translated-result');
const targetLang = document.getElementById('target-lang');
const sourceLangSelect = document.getElementById('source-lang');
const detectedLanguage = document.getElementById('detected-language');

// State
let currentMode = 'text'; // 'text' or 'voice'
let detectionTimer;

// Audio State
let mediaRecorder;
let audioChunks = [];
let isRecording = false;

const langNames = {
    af: 'Afrikaans',
    ar: 'Arabic',
    bg: 'Bulgarian',
    bn: 'Bengali',
    ca: 'Catalan',
    cs: 'Czech',
    cy: 'Welsh',
    da: 'Danish',
    el: 'Greek',
    en: 'English',
    es: 'Spanish',
    et: 'Estonian',
    fa: 'Persian',
    fi: 'Finnish',
    fr: 'French',
    gu: 'Gujarati',
    he: 'Hebrew',
    hi: 'Hindi',
    hr: 'Croatian',
    hu: 'Hungarian',
    id: 'Indonesian',
    it: 'Italian',
    kn: 'Kannada',
    lt: 'Lithuanian',
    lv: 'Latvian',
    mk: 'Macedonian',
    ml: 'Malayalam',
    mr: 'Marathi',
    zh: 'Chinese',
    'zh-cn': 'Chinese',
    'zh-tw': 'Chinese',
    ja: 'Japanese',
    de: 'German',
    my: 'Burmese',
    ne: 'Nepali',
    nl: 'Dutch',
    no: 'Norwegian',
    pa: 'Punjabi',
    pl: 'Polish',
    pt: 'Portuguese',
    ro: 'Romanian',
    ru: 'Russian',
    sk: 'Slovak',
    sl: 'Slovenian',
    so: 'Somali',
    sq: 'Albanian',
    sv: 'Swedish',
    sw: 'Swahili',
    ta: 'Tamil',
    te: 'Telugu',
    th: 'Thai',
    tl: 'Tagalog',
    tr: 'Turkish',
    uk: 'Ukrainian',
    ur: 'Urdu',
    vi: 'Vietnamese',
    ko: 'Korean',
    auto: 'Unknown'
};

function browserLanguageName(langCode) {
    const normalizedCode = String(langCode || '').replace('_', '-');
    if (!normalizedCode || normalizedCode.toLowerCase() === 'auto') return 'Unknown';

    try {
        const displayNames = new Intl.DisplayNames(['en'], { type: 'language' });
        return displayNames.of(normalizedCode) || langNames[normalizedCode.toLowerCase()] || normalizedCode.toUpperCase();
    } catch (error) {
        return langNames[normalizedCode.toLowerCase()] || normalizedCode.toUpperCase();
    }
}

function updateDetectedLanguage(langCode, langName) {
    const normalizedCode = String(langCode || 'auto').toLowerCase();
    const displayName = langName || langNames[normalizedCode] || browserLanguageName(normalizedCode);
    const selectCode = normalizedCode === 'zh-cn' ? 'zh-CN' : langCode;

    const existingOption = [...sourceLangSelect.options].find(option => option.value.toLowerCase() === String(selectCode).toLowerCase());
    if (existingOption) {
        sourceLangSelect.value = existingOption.value;
    } else {
        sourceLangSelect.value = 'auto';
    }

    detectedLanguage.textContent = `Detected source language: ${displayName}`;
}

// ---------------------------
// Morphing Text Animation
// ---------------------------
const words = ['Hello', 'Hola', 'Bonjour', 'こんにちは', '你好', 'Hallo', 'Ciao', '안녕하세요'];
let wordIndex = 0;

setInterval(() => {
    if (morphingText) {
        morphingText.style.opacity = 0;
        morphingText.style.transform = 'translateY(-10px)';
        setTimeout(() => {
            wordIndex = (wordIndex + 1) % words.length;
            morphingText.textContent = words[wordIndex];
            morphingText.style.transform = 'translateY(10px)';
            
            setTimeout(() => {
                morphingText.style.opacity = 1;
                morphingText.style.transform = 'translateY(0)';
            }, 50);
        }, 500);
    }
}, 3000);

// ---------------------------
// Authentication
// ---------------------------
function showLogin() {
    loginView.style.display = 'block';
    registerView.style.display = 'none';
    loginStatus.textContent = '';
}

function showRegister() {
    loginView.style.display = 'none';
    registerView.style.display = 'block';
    registerStatus.textContent = '';
    registerUsernameInput.focus();
}

showRegisterBtn.addEventListener('click', showRegister);
showLoginBtn.addEventListener('click', showLogin);

primaryBtn.addEventListener('click', async () => {
    const username = usernameInput.value.trim();
    const password = passwordInput.value.trim();

    if (!username || !password) {
        loginStatus.textContent = 'Username and password are required.';
        return;
    }

    try {
        const response = await fetch(`${API_URL}/login`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({ username, password })
        });
        const data = await response.json();
        
        if (response.ok) {
            authView.style.display = 'none';
            appView.style.display = 'block';
            localStorage.setItem('username', username);
            localStorage.setItem('token', data.token);
            welcomeUsername.textContent = username;
            fetchProfile(username);
        } else {
            loginStatus.textContent = data.detail || 'Login failed.';
            if (response.status === 429) {
                primaryBtn.disabled = true;
                usernameInput.disabled = true;
                passwordInput.disabled = true;
                setTimeout(() => {
                    primaryBtn.disabled = false;
                    usernameInput.disabled = false;
                    passwordInput.disabled = false;
                    loginStatus.textContent = 'You may try logging in again.';
                }, 180000);
            }
        }
    } catch (error) {
        alert('Network Error. Backend running?');
    }
});

function passwordChecks(password) {
    return {
        length: password.length >= 8,
        uppercase: /[A-Z]/.test(password),
        lowercase: /[a-z]/.test(password),
        number: /\d/.test(password),
        special: /[^A-Za-z0-9]/.test(password)
    };
}

registerPasswordInput.addEventListener('input', () => {
    const checks = passwordChecks(registerPasswordInput.value);
    Object.entries(checks).forEach(([rule, valid]) => {
        const element = document.querySelector(`[data-rule="${rule}"]`);
        element.classList.toggle('valid', valid);
        element.textContent = `${valid ? '✓' : '○'} ${element.textContent.slice(2)}`;
    });
});

registerBtn.addEventListener('click', async () => {
    const email = registerEmailInput.value.trim();
    const username = registerUsernameInput.value.trim();
    const password = registerPasswordInput.value;
    const confirmPassword = registerConfirmPasswordInput.value;

    if (!email || !username || !password || !confirmPassword) {
        registerStatus.textContent = 'Email, username, password, and confirm password are required.';
        return;
    }
    if (password !== confirmPassword) {
        registerStatus.textContent = 'Passwords do not match.';
        return;
    }
    if (!Object.values(passwordChecks(password)).every(Boolean)) {
        registerStatus.textContent = 'Please meet all password requirements.';
        return;
    }

    try {
        const response = await fetch(`${API_URL}/register`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({ email, username, password, confirm_password: confirmPassword })
        });
        const data = await response.json();
        if (response.ok) {
            registerStatus.textContent = 'Account created. You can now sign in.';
            setTimeout(showLogin, 1000);
        } else registerStatus.textContent = data.detail || 'Registration failed.';
    } catch (error) {
        registerStatus.textContent = 'Network error. Is the backend running?';
    }
});

logoutBtn.addEventListener('click', () => {
    appView.style.display = 'none';
    authView.style.display = 'block';
    usernameInput.value = '';
    passwordInput.value = '';
    loginStatus.textContent = '';
    localStorage.removeItem('username');
    document.body.classList.remove('light-theme');
});

// ---------------------------
// Profile Management
// ---------------------------
profileBtn.addEventListener('click', () => {
    translatorPanel.style.display = 'none';
    welcomeHeader.style.display = 'none';
    appNavHeader.style.display = 'none';
    profileBtn.parentElement.style.display = 'none';
    profilePanel.style.display = 'block';
});

backToAppBtn.addEventListener('click', () => {
    profilePanel.style.display = 'none';
    translatorPanel.style.display = 'flex';
    welcomeHeader.style.display = 'block';
    appNavHeader.style.display = 'flex';
    profileBtn.parentElement.style.display = 'flex';
});

async function fetchProfile(username) {
    try {
        const response = await fetch(`${API_URL}/profile/${username}`);
        if (response.ok) {
            const data = await response.json();
            profUsername.value = data.username || '';
            welcomeUsername.textContent = data.username || username;
            profEmail.value = data.email || '';
            profBio.value = data.bio || '';
            profDefaultLang.value = data.default_lang || 'es';
            profTheme.value = data.theme || 'dark';
            profAiProvider.value = data.ai_provider || 'gemini';
            
            // Apply preferences
            targetLang.value = profDefaultLang.value;
            if (profTheme.value === 'light') {
                document.body.classList.add('light-theme');
            } else {
                document.body.classList.remove('light-theme');
            }
        }
    } catch (e) { console.error('Failed to fetch profile', e); }
}

saveProfileBtn.addEventListener('click', async () => {
    const username = localStorage.getItem('username');
    if (!username) return;
    
    profileStatus.textContent = 'Saving...';
    try {
        const response = await fetch(`${API_URL}/profile/${username}`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify({
                new_username: profUsername.value,
                email: profEmail.value,
                bio: profBio.value,
                default_lang: profDefaultLang.value,
                theme: profTheme.value,
                ai_provider: profAiProvider.value
            })
        });
        const data = await response.json();
        if (response.ok) {
            profileStatus.textContent = 'Profile saved successfully!';
            
            // Update username session if it changed
            if (data.new_username && data.new_username !== username) {
                localStorage.setItem('username', data.new_username);
                welcomeUsername.textContent = data.new_username;
            }

            // Apply preferences immediately
            targetLang.value = profDefaultLang.value;
            if (profTheme.value === 'light') {
                document.body.classList.add('light-theme');
            } else {
                document.body.classList.remove('light-theme');
            }
            setTimeout(() => profileStatus.textContent = '', 3000);
        } else {
            profileStatus.textContent = data.detail || 'Failed to save.';
        }
    } catch (e) {
        profileStatus.textContent = 'Network error.';
    }
});

// ---------------------------
// Init Session
// ---------------------------
const savedUser = localStorage.getItem('username');
if (savedUser) {
    authView.style.display = 'none';
    appView.style.display = 'block';
    fetchProfile(savedUser);
}

// ---------------------------
// Mode Switching
// ---------------------------
function switchMode(mode) {
    currentMode = mode;
    modeTextBtn.classList.remove('active');
    modeVoiceBtn.classList.remove('active');
    if (modeDocBtn) modeDocBtn.classList.remove('active');
    if (modeEvalBtn) modeEvalBtn.classList.remove('active');
    
    textModeArea.style.display = 'none';
    voiceModeArea.style.display = 'none';
    if (docModeArea) docModeArea.style.display = 'none';
    if (evalModeArea) evalModeArea.style.display = 'none';

    if (mode === 'text') {
        modeTextBtn.classList.add('active');
        textModeArea.style.display = '';
    } else if (mode === 'voice') {
        modeVoiceBtn.classList.add('active');
        voiceModeArea.style.display = '';
    } else if (mode === 'doc') {
        modeDocBtn.classList.add('active');
        docModeArea.style.display = '';
    } else if (mode === 'eval') {
        modeEvalBtn.classList.add('active');
        evalModeArea.style.display = '';
    }
}

modeTextBtn.addEventListener('click', () => switchMode('text'));
modeVoiceBtn.addEventListener('click', () => switchMode('voice'));
if (modeDocBtn) modeDocBtn.addEventListener('click', () => switchMode('doc'));
if (modeEvalBtn) modeEvalBtn.addEventListener('click', () => switchMode('eval'));

// ---------------------------
// Text Translation
// ---------------------------
inputText.addEventListener('input', () => {
    clearTimeout(detectionTimer);
    const text = inputText.value.trim();

    if (!text) {
        detectedLanguage.textContent = '';
        sourceLangSelect.value = 'auto';
        return;
    }

    detectionTimer = setTimeout(async () => {
        try {
            const response = await fetch(`${API_URL}/detect-language`, {
                method: 'POST',
                headers: getAuthHeaders(),
                body: JSON.stringify({ text })
            });
            const data = await response.json();

            if (response.ok) {
                updateDetectedLanguage(data.detected_lang, data.detected_language);
            }
        } catch (error) {
            console.error('Language detection failed', error);
        }
    }, 250);
});

translateTextBtn.addEventListener('click', async () => {
    const text = inputText.value.trim();
    if (!text) return;

    translatedText.textContent = 'Translating...';
    try {
        const response = await fetch(`${API_URL}/translate/text`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({ text: text, target_lang: targetLang.value })
        });
        const data = await response.json();
        if (response.ok) {
            updateDetectedLanguage(data.detected_lang, data.detected_language);
            translatedText.textContent = data.translated_text;
        } else {
            translatedText.textContent = 'Error: ' + data.detail;
        }
    } catch (error) {
        translatedText.textContent = 'Translation failed.';
    }
});

// ---------------------------
// Voice Translation (MediaRecorder)
// ---------------------------
micBtn.addEventListener('click', async () => {
    if (isRecording) {
        stopRecording();
    } else {
        await startRecording();
    }
});

async function startRecording() {
    try {
        if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
            throw new Error('This browser does not support microphone recording.');
        }
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
            ? 'audio/webm;codecs=opus'
            : (MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '');
        mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
        audioChunks = [];

        mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) audioChunks.push(e.data);
        };

        mediaRecorder.onstop = processVoice;

        mediaRecorder.start();
        isRecording = true;
        micBtn.classList.add('recording');
        micStatus.textContent = 'Recording... tap to stop';
        transcriptionResult.textContent = '';
        detectedLanguage.textContent = '';
        voiceTranslatedResult.textContent = '';
    } catch (err) {
        micStatus.textContent = err.message || 'Microphone access denied or unavailable.';
    }
}

function stopRecording() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
        mediaRecorder.stream.getTracks().forEach(t => t.stop());
    }
    isRecording = false;
    micBtn.classList.remove('recording');
    micStatus.textContent = 'Processing with AI...';
}

async function processVoice() {
    const audioType = mediaRecorder?.mimeType || 'audio/webm';
    const extension = audioType.includes('ogg') ? 'ogg' : 'webm';
    const audioBlob = new Blob(audioChunks, { type: audioType });
    let formData = new FormData();
    formData.append("audio", audioBlob, `recording.${extension}`);
    formData.append("target_lang", targetLang.value);
    formData.append("source_lang", sourceLangSelect.value);
    formData.append("username", localStorage.getItem('username') || '');

    micStatus.textContent = 'Processing...';
    try {
        const response = await fetch(`${API_URL}/translate/voice`, {
            method: 'POST',
            headers: getAuthHeaders(true),
            body: formData
        });
        const data = await response.json();
        
        if (response.ok) {
            updateDetectedLanguage(data.detected_lang, data.detected_language);
            transcriptionResult.textContent = `Detected source language: ${data.detected_language || langNames[data.detected_lang?.toLowerCase()] || 'Unknown'}\nYou said: "${data.original_text}"`;
            voiceTranslatedResult.textContent = data.translated_text;
            
            // Play translated audio
            const audioUrl = `${API_URL}/audio/${data.audio_filename}`;
            const audio = new Audio(audioUrl);
            audio.play().catch(() => {
                micStatus.textContent = 'Translation ready. Press play in your browser to hear it.';
            });
        } else {
            voiceTranslatedResult.textContent = data.detail || 'Translation failed.';
        }
    } catch (e) {
        voiceTranslatedResult.textContent = 'Error processing voice. Check the backend log and API key.';
    } finally {
        micStatus.textContent = 'Tap to speak';
    }
}

// ---------------------------
// Greeting Animation
// ---------------------------
const greetings = [
    "Welcome back,",
    "Bienvenido,",
    "Bienvenue,",
    "欢迎回来,",
    "お帰りなさい,",
    "مرحباً بعودتك,",
    "С возвращением,",
    "Bentornato,"
];

let greetingIndex = 0;
setInterval(() => {
    // Only animate if the app view is visible
    if (appView.style.display !== 'none' && welcomeHeader.style.display !== 'none') {
        welcomeGreeting.classList.add('fade-out');
        setTimeout(() => {
            greetingIndex = (greetingIndex + 1) % greetings.length;
            welcomeGreeting.textContent = greetings[greetingIndex];
            welcomeGreeting.classList.remove('fade-out');
        }, 500);
    }
}, 4000);

// ---------------------------
// Document Mode
// ---------------------------
const fileUpload = document.getElementById('file-upload');
const translateDocBtn = document.getElementById('translate-doc-btn');
const docTranslatedResult = document.getElementById('doc-translated-result');
const selectDocumentBtn = document.getElementById('select-document-btn');
const documentFileLabel = document.getElementById('document-file-label');
const documentSummary = document.getElementById('document-summary');
const documentStatus = document.getElementById('doc-status');
const documentReader = document.getElementById('document-reader');
const readerTitle = document.getElementById('reader-title');
const readerMeta = document.getElementById('reader-meta');
const downloadDocBtn = document.getElementById('download-doc-btn');
const downloadModal = document.getElementById('download-modal');
const confirmDownloadBtn = document.getElementById('confirm-download-btn');
const downloadModalStatus = document.getElementById('download-modal-status');
const downloadOptions = [...document.querySelectorAll('.download-option')];
const documentDropzone = document.getElementById('document-dropzone');
let uploadedDocText = "";
let uploadedDocument = null;
let translatedDocumentText = "";
let selectedDownloadFormat = localStorage.getItem('translation-download-format') || '.docx';

function setDownloadFormat(format) {
    selectedDownloadFormat = ['.txt', '.pdf', '.docx'].includes(format) ? format : '.docx';
    localStorage.setItem('translation-download-format', selectedDownloadFormat);
    downloadOptions.forEach(option => {
        const selected = option.dataset.format === selectedDownloadFormat;
        option.classList.toggle('selected', selected);
        option.setAttribute('aria-checked', String(selected));
    });
}

function closeDownloadModal() {
    if (downloadModal) downloadModal.hidden = true;
}

downloadOptions.forEach(option => option.addEventListener('click', () => setDownloadFormat(option.dataset.format)));
document.querySelectorAll('[data-close-download]').forEach(element => element.addEventListener('click', closeDownloadModal));
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && downloadModal && !downloadModal.hidden) closeDownloadModal();
});
setDownloadFormat(selectedDownloadFormat);

if (fileUpload) {
    selectDocumentBtn.addEventListener('click', () => fileUpload.click());
    function handleDocumentSelection(file) {
        const extension = `.${file.name.split('.').pop().toLowerCase()}`;
        if (!['.txt', '.md', '.csv', '.json', '.html', '.htm', '.xml', '.pdf', '.docx'].includes(extension)) {
            documentStatus.textContent = 'Please choose a PDF, DOCX, TXT, MD, CSV, JSON, HTML, or XML file.';
            return;
        }
        uploadedDocument = file;
        uploadedDocText = '';
        translatedDocumentText = '';
        documentFileLabel.textContent = file.name;
        documentSummary.hidden = false;
        documentSummary.innerHTML = `<span class="summary-dot"></span><span>${formatBytes(file.size)} ready to translate</span>`;
        documentStatus.textContent = '';
        translateDocBtn.style.display = 'inline-flex';
        documentReader.hidden = true;
        downloadDocBtn.disabled = true;
    }

    fileUpload.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) handleDocumentSelection(file);
    });

    ['dragenter', 'dragover'].forEach(eventName => documentDropzone.addEventListener(eventName, event => {
        event.preventDefault();
        documentDropzone.classList.add('drag-over');
    }));
    ['dragleave', 'drop'].forEach(eventName => documentDropzone.addEventListener(eventName, event => {
        event.preventDefault();
        documentDropzone.classList.remove('drag-over');
    }));
    documentDropzone.addEventListener('drop', event => {
        const file = event.dataTransfer.files[0];
        if (file) handleDocumentSelection(file);
    });

    translateDocBtn.addEventListener('click', async () => {
        if (!uploadedDocument) return;
        translateDocBtn.disabled = true;
        translateDocBtn.textContent = 'Translating…';
        documentStatus.textContent = 'Extracting text and translating each section…';
        try {
            const formData = new FormData();
            formData.append('file', uploadedDocument);
            formData.append('target_lang', targetLang.value);
            const response = await fetch(`${API_URL}/translate/document-groq`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: formData
            });
            const data = await response.json();
            if (response.ok) {
                translatedDocumentText = data.translated_text;
                readerTitle.textContent = data.filename;
                downloadDocBtn.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M5 21h14"/></svg>Download';
                readerMeta.textContent = `${data.detected_language} → ${browserLanguageName(targetLang.value)} · ${data.source_characters.toLocaleString()} characters · ${data.chunks} sections`;
                docTranslatedResult.innerHTML = data.translated_text.split(/\n\s*\n/).map(paragraph => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br>')}</p>`).join('');
                documentReader.hidden = false;
                downloadDocBtn.disabled = false;
                documentStatus.textContent = 'Translation complete. Your clean reading view is ready below.';
                documentReader.scrollIntoView({ behavior: 'smooth', block: 'start' });
            } else {
                documentStatus.textContent = data.detail || 'Translation failed.';
            }
        } catch (e) {
            documentStatus.textContent = 'Could not connect to the translation service.';
        } finally {
            translateDocBtn.disabled = false;
            translateDocBtn.textContent = 'Translate document';
        }
    });

    downloadDocBtn.addEventListener('click', () => {
        if (!translatedDocumentText) return;
        const originalExtension = `.${(uploadedDocument?.name || 'txt').split('.').pop().toLowerCase()}`;
        setDownloadFormat(localStorage.getItem('translation-download-format') || originalExtension);
        downloadModalStatus.textContent = '';
        downloadModal.hidden = false;
    });

    confirmDownloadBtn.addEventListener('click', async () => {
        if (!translatedDocumentText) return;
        confirmDownloadBtn.disabled = true;
        confirmDownloadBtn.textContent = 'Preparing download…';
        try {
            const formData = new FormData();
            formData.append('translated_text', translatedDocumentText);
            formData.append('filename', uploadedDocument?.name || 'translated-document.txt');
            formData.append('file_type', selectedDownloadFormat);
            const response = await fetch(`${API_URL}/translate/document/download`, { method: 'POST', body: formData });
            if (!response.ok) throw new Error((await response.json()).detail || 'Download failed.');
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `${(uploadedDocument?.name || 'translated-document').replace(/\.[^.]+$/, '')}-translated${selectedDownloadFormat}`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
            closeDownloadModal();
        } catch (error) {
            downloadModalStatus.textContent = error.message || 'Could not prepare the download.';
        } finally {
            confirmDownloadBtn.disabled = false;
            confirmDownloadBtn.textContent = 'Download selected format';
        }
    });
}

function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function escapeHtml(value) {
    return String(value).replace(/[&<>'"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]));
}

// ---------------------------
// Evaluation Mode
// ---------------------------
const evaluateBtn = document.getElementById('evaluate-btn');
const evalInputText = document.getElementById('eval-input-text');
const evalReferenceText = document.getElementById('eval-reference-text');
const evalResults = document.getElementById('eval-results');
const evalTranslatedText = document.getElementById('eval-translated-text');
const evalBleuScore = document.getElementById('eval-bleu-score');

if (evaluateBtn) {
    evaluateBtn.addEventListener('click', async () => {
        const text = evalInputText.value.trim();
        const reference = evalReferenceText.value.trim();
        if (!text || !reference) {
            alert('Both source text and reference text are required for evaluation.');
            return;
        }

        evaluateBtn.textContent = 'Evaluating...';
        evalResults.style.display = 'none';

        try {
            const response = await fetch(`${API_URL}/evaluate`, {
                method: 'POST',
                headers: getAuthHeaders(),
                body: JSON.stringify({ text: text, reference: reference, target_lang: targetLang.value })
            });
            const data = await response.json();
            
            if (response.ok) {
                evalTranslatedText.textContent = data.translated_text;
                // BLEU score is usually 0 to 1, we can show it as a percentage or 0.xxx
                evalBleuScore.textContent = data.bleu_score.toFixed(4);
                evalResults.style.display = 'block';
            } else {
                alert('Evaluation failed: ' + (data.detail || 'Unknown error'));
            }
        } catch (e) {
            alert('Error connecting to evaluation API.');
        } finally {
            evaluateBtn.textContent = 'Translate & Evaluate';
        }
    });
}
