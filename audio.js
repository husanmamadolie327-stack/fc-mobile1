// Web Audio API Sound Synthesizer for FC Mobile 3D Arcade

const AudioEngine = {
    ctx: null,
    soundEnabled: true,
    crowdEnabled: true,
    crowdSource: null,
    crowdGain: null,

    // Initialize Web Audio Context on first interaction
    init() {
        if (this.ctx) return;
        
        try {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            this.ctx = new AudioContext();
            
            // Start ambient crowd loop if enabled
            if (this.crowdEnabled) {
                this.startCrowdAmbiance();
            }
        } catch (e) {
            console.error("Audio Context initialize error:", e);
        }
    },

    // Synthesize ball kick sound (Low punch sound)
    playKick(power = 1.0) {
        if (!this.soundEnabled) return;
        this.init();
        if (!this.ctx) return;

        const ctx = this.ctx;
        const now = ctx.currentTime;

        const osc = ctx.createOscillator();
        const gainNode = ctx.createGain();

        osc.connect(gainNode);
        gainNode.connect(ctx.destination);

        // Pitch envelope: drops rapidly from 180Hz to 40Hz
        osc.frequency.setValueAtTime(150 + power * 50, now);
        osc.frequency.exponentialRampToValueAtTime(30, now + 0.12);

        // Volume envelope
        gainNode.gain.setValueAtTime(power * 0.8, now);
        gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.15);

        osc.start(now);
        osc.stop(now + 0.16);
    },

    // Synthesize metallic clank when ball hits the goal post
    playPostHit() {
        if (!this.soundEnabled) return;
        this.init();
        if (!this.ctx) return;

        const ctx = this.ctx;
        const now = ctx.currentTime;

        // Mix multiple high frequencies to create metallic clank
        const frequencies = [800, 1100, 1500, 1900];
        const duration = 0.35;

        frequencies.forEach(f => {
            const osc = ctx.createOscillator();
            const gainNode = ctx.createGain();

            osc.type = 'sine';
            osc.frequency.value = f;

            osc.connect(gainNode);
            gainNode.connect(ctx.destination);

            gainNode.gain.setValueAtTime(0.12, now);
            gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

            osc.start(now);
            osc.stop(now + duration + 0.05);
        });
    },

    // Synthesize referee whistle (Double high pitch frequency with LFO vibration)
    playWhistle(isDouble = false) {
        if (!this.soundEnabled) return;
        this.init();
        if (!this.ctx) return;

        const ctx = this.ctx;
        const now = ctx.currentTime;

        const playSingleBlow = (startTime, duration) => {
            const osc1 = ctx.createOscillator();
            const osc2 = ctx.createOscillator();
            const lfo = ctx.createOscillator();
            const lfoGain = ctx.createGain();
            const gainNode = ctx.createGain();

            osc1.type = 'sine';
            osc1.frequency.setValueAtTime(1000, startTime);

            osc2.type = 'sine';
            osc2.frequency.setValueAtTime(1040, startTime);

            // LFO for referee whistle vibration
            lfo.frequency.value = 35; // 35Hz vibration
            lfoGain.gain.value = 30;  // frequency offset range

            lfo.connect(lfoGain);
            lfoGain.connect(osc1.frequency);
            lfoGain.connect(osc2.frequency);

            osc1.connect(gainNode);
            osc2.connect(gainNode);
            gainNode.connect(ctx.destination);

            // Whistle envelope
            gainNode.gain.setValueAtTime(0, startTime);
            gainNode.gain.linearRampToValueAtTime(0.25, startTime + 0.05);
            gainNode.gain.linearRampToValueAtTime(0.25, startTime + duration - 0.08);
            gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

            lfo.start(startTime);
            osc1.start(startTime);
            osc2.start(startTime);

            lfo.stop(startTime + duration + 0.05);
            osc1.stop(startTime + duration + 0.05);
            osc2.stop(startTime + duration + 0.05);
        };

        if (isDouble) {
            playSingleBlow(now, 0.25);
            playSingleBlow(now + 0.35, 0.5);
        } else {
            playSingleBlow(now, 0.6);
        }
    },

    // Synthesize dynamic crowd cheering using white noise bandpassed
    playGoalCheer() {
        if (!this.soundEnabled) return;
        this.init();
        if (!this.ctx) return;

        const ctx = this.ctx;
        const now = ctx.currentTime;
        const duration = 3.5;

        // Create white noise buffer
        const bufferSize = ctx.sampleRate * duration;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const noiseNode = ctx.createBufferSource();
        noiseNode.buffer = buffer;

        // Bandpass filter to make it sound like human crowd cheer
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(300, now);
        filter.frequency.exponentialRampToValueAtTime(900, now + 0.4); // cheer rises in pitch
        filter.frequency.exponentialRampToValueAtTime(400, now + duration); // cheer subsides
        filter.Q.value = 1.0;

        const gainNode = ctx.createGain();
        gainNode.gain.setValueAtTime(0, now);
        gainNode.gain.linearRampToValueAtTime(0.45, now + 0.2); // quick swell
        gainNode.gain.exponentialRampToValueAtTime(0.01, now + duration); // slow fade

        noiseNode.connect(filter);
        filter.connect(gainNode);
        gainNode.connect(ctx.destination);

        noiseNode.start(now);
        noiseNode.stop(now + duration + 0.1);
    },

    // Continuous ambient stadium roar
    startCrowdAmbiance() {
        if (!this.crowdEnabled) return;
        this.init();
        if (!this.ctx) return;
        if (this.crowdSource) return;

        const ctx = this.ctx;
        const now = ctx.currentTime;
        const bufferDuration = 5.0; // 5 second loop

        // Create low-pass white noise for background rumble
        const bufferSize = ctx.sampleRate * bufferDuration;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        this.crowdSource = ctx.createBufferSource();
        this.crowdSource.buffer = buffer;
        this.crowdSource.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 250; // Muffly low frequency background hum
        filter.Q.value = 0.5;

        this.crowdGain = ctx.createGain();
        this.crowdGain.gain.setValueAtTime(0, now);
        this.crowdGain.gain.linearRampToValueAtTime(0.12, now + 1.5); // fade in slowly

        this.crowdSource.connect(filter);
        filter.connect(this.crowdGain);
        this.crowdGain.connect(ctx.destination);

        this.crowdSource.start(now);
    },

    // Stop ambient crowd sound
    stopCrowdAmbiance() {
        if (this.crowdSource) {
            try {
                this.crowdSource.stop();
            } catch(e) {}
            this.crowdSource = null;
        }
        this.crowdGain = null;
    },

    // Setters called from settings UI
    toggleSound(enabled) {
        this.soundEnabled = enabled;
        if (!enabled) {
            // also turn off crowd
            this.toggleCrowd(false);
        }
    },

    toggleCrowd(enabled) {
        this.crowdEnabled = enabled;
        if (enabled && this.soundEnabled) {
            this.startCrowdAmbiance();
        } else {
            this.stopCrowdAmbiance();
        }
    }
};
