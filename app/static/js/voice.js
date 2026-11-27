// Web Speech API Integration for WeatherGPT (STT & TTS with Headphone Support + Pause/Submit)
class VoiceAssistant {
    constructor() {
        this.recognition = null;
        this.isListening = false;
        this.isPaused = false;
        this.lastQueryWasVoice = false;
        this.isSpeaking = false;
        this.synth = window.speechSynthesis || null;
        this.voices = [];
        this.activeStream = null;
        this.audioCtx = null;
        this.meterTimer = null;
        this.submitTimer = null;
        this.hasSubmittedSession = false;
        this.pendingTranscript = "";
        this.pausedPrefix = "";
        this.lastLangCode = "en-IN";
        this.selectedDeviceId = localStorage.getItem("weathergpt_mic_id") || "";
        this.initRecognition();
        this.initVoices();
        this.initDeviceSelector();
    }

    initVoices() {
        if (!this.synth) return;
        const load = () => {
            this.voices = this.synth.getVoices() || [];
        };
        load();
        if (typeof this.synth.onvoiceschanged !== "undefined") {
            this.synth.onvoiceschanged = load;
        }
    }

    async initDeviceSelector() {
        const select = document.getElementById("mic-device-select");
        if (!select || !navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;

        select.addEventListener("change", (e) => {
            this.selectedDeviceId = e.target.value;
            localStorage.setItem("weathergpt_mic_id", this.selectedDeviceId);
        });

        await this.refreshAudioDevices();
        navigator.mediaDevices.addEventListener?.("devicechange", () => this.refreshAudioDevices());
    }

    async refreshAudioDevices() {
        const select = document.getElementById("mic-device-select");
        if (!select || !navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const mics = devices.filter(d => d.kind === "audioinput");
            const currentVal = this.selectedDeviceId;

            select.innerHTML = `<option value="">Mic: System Default</option>` + mics.map((m, idx) => {
                const label = m.label || `Microphone ${idx + 1}`;
                const selected = m.deviceId === currentVal ? "selected" : "";
                return `<option value="${m.deviceId}" ${selected}>${label}</option>`;
            }).join("");
        } catch (e) {
            console.warn("Could not enumerate audio devices:", e);
        }
    }

    initRecognition() {
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRec) {
            console.log("SpeechRecognition not supported in this browser environment.");
            return;
        }

        this.recognition = new SpeechRec();
        this.recognition.continuous = true;
        this.recognition.interimResults = true;
        this.recognition.maxAlternatives = 1;

        this.recognition.onstart = () => {
            this.isListening = true;
            this.isPaused = false;
            this.hasSubmittedSession = false;
            clearTimeout(this.submitTimer);
            this.updateUIListening(true, "Listening... Speak your question (or Pause / Submit)");
        };

        this.recognition.onresult = (event) => {
            if (!this.isListening || this.isPaused || this.hasSubmittedSession) return;

            let finalPart = "";
            let interimPart = "";

            for (let i = 0; i < event.results.length; i++) {
                const text = event.results[i][0].transcript;
                if (event.results[i].isFinal) {
                    finalPart += text + " ";
                } else {
                    interimPart += text;
                }
            }

            const newSpeech = (finalPart + interimPart).replace(/\s+/g, " ").trim();
            const combined = [this.pausedPrefix, newSpeech].filter(Boolean).join(" ").trim();
            this.pendingTranscript = combined;

            const input = document.getElementById("chat-query-input");
            if (input && combined) {
                input.value = combined;
            }

            // Wait for a natural 1.3s pause after speech before auto-submitting ONCE (unless user clicked Pause)
            clearTimeout(this.submitTimer);
            if (combined && finalPart.trim() && !this.isPaused) {
                this.submitTimer = setTimeout(() => {
                    if (!this.isPaused) {
                        this.finalizeVoiceQuery();
                    }
                }, 1300);
            }
        };

        this.recognition.onerror = (e) => {
            if (e.error === "aborted") return;
            console.warn("Speech recognition error:", e.error);
            this.isListening = false;
            this.cleanupAudioMonitor();
            const errorMessages = {
                "not-allowed": "Microphone permission denied. Allow mic access in browser site settings.",
                "service-not-allowed": "Speech service blocked. Use Chrome/Edge over HTTPS or localhost.",
                "no-speech": "No speech heard. If using Bluetooth headphones, check Windows Sound Input & unmute mic.",
                "audio-capture": "No microphone found. Check your headphone connection.",
                "network": "Browser speech recognition network error (some browsers like Brave block Google Speech servers)."
            };
            const msg = errorMessages[e.error] || `Voice input error (${e.error}). Please try again or type your query.`;
            this.showVoiceFeedback(msg, true);
        };

        this.recognition.onend = () => {
            this.isListening = false;
            this.cleanupAudioMonitor();
            const micBtn = document.getElementById("btn-voice-mic");
            if (micBtn) micBtn.classList.remove("listening");

            if (this.isPaused) {
                return;
            }

            const statusIndicator = document.getElementById("voice-status-indicator");
            if (statusIndicator && statusIndicator.dataset.error !== "1") {
                statusIndicator.style.display = "none";
            }
            if (!this.hasSubmittedSession && this.pendingTranscript) {
                this.finalizeVoiceQuery();
            }
        };
    }

    togglePause() {
        if (!this.recognition) return;

        if (!this.isPaused) {
            // Pause listening without submitting
            clearTimeout(this.submitTimer);
            this.isPaused = true;
            this.isListening = false;
            const input = document.getElementById("chat-query-input");
            const currentVal = (input ? input.value : this.pendingTranscript).trim();
            this.pausedPrefix = currentVal;
            this.pendingTranscript = currentVal;

            this.cleanupAudioMonitor(true);
            try { this.recognition.stop(); } catch (e) {}

            this.updateUIPaused();
        } else {
            // Resume listening and keep existing pausedPrefix
            this.isPaused = false;
            this.startListening(this.lastLangCode, true);
        }
    }

    submitVoiceNow() {
        clearTimeout(this.submitTimer);
        const input = document.getElementById("chat-query-input");
        const currentText = (input ? input.value : this.pendingTranscript).trim();
        this.pendingTranscript = currentText;
        this.isPaused = false;
        this.pausedPrefix = "";
        this.finalizeVoiceQuery();
    }

    finalizeVoiceQuery() {
        clearTimeout(this.submitTimer);
        if (this.hasSubmittedSession) return;

        const input = document.getElementById("chat-query-input");
        const text = (this.pendingTranscript || (input ? input.value : "")).trim();
        if (!text) {
            this.stopListening();
            return;
        }

        this.hasSubmittedSession = true;
        this.lastQueryWasVoice = true;
        this.isPaused = false;
        this.pausedPrefix = "";
        this.pendingTranscript = "";

        if (input) input.value = text;

        this.stopListening();
        if (window.handleChatSubmit) {
            window.handleChatSubmit();
        }
    }

    async startListening(langCode = "en-IN", isResuming = false) {
        this.lastLangCode = langCode || this.lastLangCode;

        if (!window.isSecureContext && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
            this.showVoiceFeedback("Voice input requires HTTPS or localhost. Open via https:// or 127.0.0.1.", true);
            return;
        }
        if (!this.recognition) {
            this.showVoiceFeedback("Speech recognition is not supported in this browser. Try Google Chrome or Microsoft Edge.", true);
            return;
        }
        if (!isResuming && this.isListening) {
            if (this.pendingTranscript && !this.hasSubmittedSession) {
                this.finalizeVoiceQuery();
            } else {
                this.stopListening();
            }
            return;
        }
        if (!isResuming) {
            this.isPaused = false;
            this.pausedPrefix = "";
            this.pendingTranscript = "";
        }

        try {
            if (this.synth && this.synth.speaking) {
                this.synth.cancel();
            }

            let audioTrack = null;
            if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
                this.updateUIListening(true, "Connecting headphone microphone...");
                const constraints = {
                    audio: this.selectedDeviceId
                        ? { deviceId: { exact: this.selectedDeviceId }, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
                        : { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
                };
                this.activeStream = await navigator.mediaDevices.getUserMedia(constraints);
                audioTrack = this.activeStream.getAudioTracks()[0] || null;
                await this.refreshAudioDevices();

                this.startAudioMonitor(this.activeStream, audioTrack ? audioTrack.label : "Microphone");
                await new Promise(resolve => setTimeout(resolve, 250));
            }

            this.recognition.lang = this.lastLangCode;

            let startedWithTrack = false;
            if (audioTrack) {
                try {
                    this.recognition.start(audioTrack);
                    startedWithTrack = true;
                } catch (trackErr) {
                    startedWithTrack = false;
                }
            }
            if (!startedWithTrack) {
                this.recognition.start();
            }
        } catch (e) {
            console.error("Start speech recognition failed:", e);
            this.cleanupAudioMonitor();
            if (e && (e.name === "NotAllowedError" || e.name === "PermissionDeniedError")) {
                this.showVoiceFeedback("Microphone access denied. Allow mic permission in browser settings.", true);
            } else if (e && e.name === "NotFoundError") {
                this.showVoiceFeedback("Selected headphone mic not found. Switch mic dropdown to System Default.", true);
            } else {
                this.showVoiceFeedback("Could not start microphone. Check headphone connection and try again.", true);
            }
        }
    }

    startAudioMonitor(stream, deviceLabel) {
        this.cleanupAudioMonitor(false);
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            this.audioCtx = new AudioCtx();
            const source = this.audioCtx.createMediaStreamSource(stream);
            const analyser = this.audioCtx.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);

            const data = new Uint8Array(analyser.frequencyBinCount);
            let peakSeen = 0;
            const startedAt = Date.now();

            this.meterTimer = setInterval(() => {
                if (!this.isListening || this.isPaused) return;
                analyser.getByteTimeDomainData(data);
                let maxDev = 0;
                for (let i = 0; i < data.length; i++) {
                    const dev = Math.abs(data[i] - 128);
                    if (dev > maxDev) maxDev = dev;
                }
                if (maxDev > peakSeen) peakSeen = maxDev;

                if (Date.now() - startedAt > 3000 && peakSeen < 2) {
                    this.showVoiceFeedback(
                        `No audio signal from "${deviceLabel}". Check headphone mute or Windows Sound Input.`,
                        true
                    );
                }
            }, 250);
        } catch (e) {
            console.warn("Audio monitor error:", e);
        }
    }

    cleanupAudioMonitor(stopStream = true) {
        if (this.meterTimer) {
            clearInterval(this.meterTimer);
            this.meterTimer = null;
        }
        if (this.audioCtx) {
            try { this.audioCtx.close(); } catch (e) {}
            this.audioCtx = null;
        }
        if (stopStream && this.activeStream) {
            this.activeStream.getTracks().forEach(t => {
                try { t.stop(); } catch (e) {}
            });
            this.activeStream = null;
        }
    }

    stopListening() {
        clearTimeout(this.submitTimer);
        this.isListening = false;
        this.isPaused = false;
        this.updateUIListening(false);
        this.cleanupAudioMonitor(true);
        if (this.recognition) {
            try { this.recognition.stop(); } catch (e) {}
        }
    }

    updateUIListening(active, message = "") {
        const micBtn = document.getElementById("btn-voice-mic");
        const statusIndicator = document.getElementById("voice-status-indicator");
        const statusText = document.getElementById("voice-status-text");
        const wave = document.getElementById("voice-sound-wave");
        const pauseBtn = document.getElementById("btn-voice-pause");
        const actions = document.getElementById("voice-bar-actions");

        if (micBtn) micBtn.classList.toggle("listening", active);
        if (wave) wave.classList.remove("paused");
        if (pauseBtn) pauseBtn.innerHTML = "⏸ Pause";
        if (actions) actions.style.display = "flex";

        if (statusIndicator) {
            statusIndicator.dataset.error = "0";
            statusIndicator.style.background = "rgba(239, 68, 68, 0.16)";
            statusIndicator.style.color = "#FCA5A5";
            if (statusText && message) statusText.innerText = message;
            statusIndicator.style.display = active ? "flex" : "none";
        }
    }

    updateUIPaused() {
        const micBtn = document.getElementById("btn-voice-mic");
        const statusIndicator = document.getElementById("voice-status-indicator");
        const statusText = document.getElementById("voice-status-text");
        const wave = document.getElementById("voice-sound-wave");
        const pauseBtn = document.getElementById("btn-voice-pause");
        const actions = document.getElementById("voice-bar-actions");

        if (micBtn) micBtn.classList.remove("listening");
        if (wave) wave.classList.add("paused");
        if (pauseBtn) pauseBtn.innerHTML = "▶ Resume";
        if (actions) actions.style.display = "flex";

        if (statusIndicator) {
            statusIndicator.dataset.error = "0";
            statusIndicator.style.background = "rgba(96, 165, 250, 0.14)";
            statusIndicator.style.color = "#BFDBFE";
            if (statusText) statusText.innerText = "Voice input paused — click Resume to continue or Submit to send";
            statusIndicator.style.display = "flex";
        }
    }

    showVoiceFeedback(message, isError = false) {
        const micBtn = document.getElementById("btn-voice-mic");
        const statusIndicator = document.getElementById("voice-status-indicator");
        const statusText = document.getElementById("voice-status-text");
        const wave = document.getElementById("voice-sound-wave");
        const actions = document.getElementById("voice-bar-actions");

        if (micBtn) micBtn.classList.remove("listening");
        if (wave) wave.classList.add("paused");
        if (actions) actions.style.display = isError ? "none" : "flex";

        if (statusIndicator) {
            statusIndicator.dataset.error = isError ? "1" : "0";
            statusIndicator.style.background = isError ? "rgba(245, 158, 11, 0.16)" : "rgba(96, 165, 250, 0.16)";
            statusIndicator.style.color = isError ? "#FDE68A" : "#BFDBFE";
            if (statusText) statusText.innerText = message;
            statusIndicator.style.display = "flex";
            clearTimeout(this._feedbackTimer);
            this._feedbackTimer = setTimeout(() => {
                if (!this.isListening && !this.isPaused) {
                    statusIndicator.style.display = "none";
                    statusIndicator.dataset.error = "0";
                }
            }, 6500);
        }
    }

    pickBestVoice(bcp47) {
        if (!this.voices || this.voices.length === 0) {
            this.voices = (this.synth && this.synth.getVoices()) || [];
        }
        const prefix = bcp47.split("-")[0].toLowerCase();
        return (
            this.voices.find(v => v.lang && v.lang.toLowerCase() === bcp47.toLowerCase()) ||
            this.voices.find(v => v.lang && v.lang.toLowerCase().startsWith(prefix)) ||
            this.voices.find(v => v.default) ||
            this.voices[0] ||
            null
        );
    }

    speak(text, lang = "en") {
        if (!this.synth) {
            this.showVoiceFeedback("Text-to-Speech is not supported in this browser.", true);
            return;
        }

        if (this.synth.speaking) {
            this.synth.cancel();
            this.isSpeaking = false;
            return;
        }

        const cleanText = String(text || "")
            .replace(/\*\*/g, "")
            .replace(/\*/g, "")
            .replace(/`/g, "")
            .replace(/#/g, "")
            .replace(/•/g, ", ")
            .replace(/[\u{1F300}-\u{1FAFF}]/gu, "")
            .trim();

        if (!cleanText) return;

        const langMap = {
            "en": "en-IN",
            "hi": "hi-IN",
            "bn": "bn-IN",
            "te": "te-IN",
            "ta": "ta-IN",
            "mr": "mr-IN",
            "gu": "gu-IN",
            "kn": "kn-IN"
        };
        const targetLang = langMap[lang] || "en-IN";

        this.synth.cancel();
        setTimeout(() => {
            const utterance = new SpeechSynthesisUtterance(cleanText);
            const matchedVoice = this.pickBestVoice(targetLang);
            if (matchedVoice) {
                utterance.voice = matchedVoice;
                utterance.lang = matchedVoice.lang;
            } else {
                utterance.lang = targetLang;
            }
            utterance.rate = 1.0;
            utterance.pitch = 1.0;
            utterance.onstart = () => { this.isSpeaking = true; };
            utterance.onend = () => { this.isSpeaking = false; };
            utterance.onerror = () => { this.isSpeaking = false; };

            if (this.synth.paused) {
                this.synth.resume();
            }
            this.synth.speak(utterance);
        }, 50);
    }
}

window.voiceAssistant = new VoiceAssistant();
