import { CONFIG } from './modules/config.js';
import { getInitialAppState } from './modules/state.js';
import { shuffleArray, formatTime } from './modules/utils.js';
import { fetchManifest, fetchQuiz, getSubQuizName, getSubQuizzes, parseQuizData, validateQuizFile } from './modules/dataLoader.js';
import { formatQuestionCount, formatSubQuizCount, showScreen, renderSubjectCard, updateProgressBar } from './modules/ui.js';
import { setupNavigationProtection, initGrillResizer, setupKeyboardSupport } from './modules/events.js';
import { ALL_PACK_QUESTIONS, getSubQuizLinks, isQuizHash, makeQuizHash, parseQuizHash } from './modules/quizLinks.js';

/**
 * Main Quiz Application Class
 */
class QuizApp {
    constructor() {
        this.state = getInitialAppState();
        this.catalogQuestions = new Map();
        this.catalogReady = false;
        this.activePack = null;
        this.setupHash = '';
        this.currentQuizHash = '';
        this.init();
    }

    /**
     * Initialize the application
     */
    async init() {
        this.bindGlobalEvents();
        this.setupTimerInput();
        this.setupKeyboardSupport();
        this.setupNavigationProtection();
        this.initGrillResizer();
        this.setupQuizViewport();
        const selfAssessmentToggle = document.getElementById('selfAssessmentToggle');
        selfAssessmentToggle.addEventListener('change', () => {
            this.state.selfAssessment = selfAssessmentToggle.checked;
        });

        // Initialize WorkshopManager early for global Drag & Drop
        if (window.WorkshopManager) {
            window.WorkshopManager.init();
        }
        window.addEventListener('hashchange', () => this.openLinkedQuiz());
        await this.loadSubjects();
        this.catalogReady = true;
        this.openLinkedQuiz();
    }

    initGrillResizer() {
        const grill = document.getElementById('quizGrill');
        const resizer = document.getElementById('quizGrillResizer');
        initGrillResizer(grill, resizer);
    }

    setupQuizViewport() {
        const viewport = window.visualViewport;
        if (!viewport) return;
        const screen = document.getElementById(CONFIG.SCREENS.QUIZ);
        const update = () => {
            if (viewport.scale !== 1) {
                screen.style.removeProperty('--quiz-viewport-height');
                screen.style.removeProperty('--quiz-viewport-top');
                return;
            }
            screen.style.setProperty('--quiz-viewport-height', `${viewport.height}px`);
            screen.style.setProperty('--quiz-viewport-top', `${viewport.offsetTop}px`);
        };
        viewport.addEventListener('resize', update);
        viewport.addEventListener('scroll', update);
        update();
    }

    setupNavigationProtection() {
        setupNavigationProtection(() => {
            const quizScreen = document.getElementById(CONFIG.SCREENS.QUIZ);
            const isQuizActive = quizScreen && !quizScreen.classList.contains('hidden');

            const workshopScreen = document.getElementById(CONFIG.SCREENS.WORKSHOP);
            const isWorkshopActive = workshopScreen && !workshopScreen.classList.contains('hidden');
            const hasWorkshopContent = window.WorkshopManager && window.WorkshopManager.hasUnsavedContent();

            return (isQuizActive && !this.state.quizCompleted && !this.state.isReviewing) ||
                (isWorkshopActive && hasWorkshopContent);
        });
    }

    setupKeyboardSupport() {
        setupKeyboardSupport({
            shouldIgnore: (e) => {
                const quizScreen = document.getElementById(CONFIG.SCREENS.QUIZ);
                if (quizScreen.classList.contains('hidden')) return true;
                const target = e.target;
                return (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
            },
            handleModal: (e) => {
                const confirmationModal = document.getElementById('confirmationModal');
                if (confirmationModal && !confirmationModal.classList.contains('hidden')) {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        this.confirmFinish();
                    } else if (e.key === 'Backspace' || e.key === 'Escape') {
                        e.preventDefault();
                        this.hideFinishConfirmation();
                    }
                    return true;
                }
                return false;
            },
            onEscape: () => this.attemptCloseQuiz(),
            onToggleFlag: () => this.toggleFlag(),
            onToggleGrill: () => this.toggleGrill(),
            onNext: () => {
                const nextBtn = document.getElementById(CONFIG.SELECTORS.NEXT_BTN);
                if (nextBtn && !nextBtn.disabled) nextBtn.click();
            },
            onPrev: () => {
                const prevBtn = document.getElementById(CONFIG.SELECTORS.PREV_BTN);
                if (prevBtn && !prevBtn.disabled) prevBtn.click();
            },
            onJump: (offset) => {
                let newIndex = this.state.currentQuestionIndex + offset;
                if (newIndex < 0) newIndex = 0;
                if (newIndex >= this.state.totalQuestions) newIndex = this.state.totalQuestions - 1;
                if (newIndex !== this.state.currentQuestionIndex) {
                    this.jumpToQuestion(newIndex);
                }
            },
            onNumber: (index) => {
                const container = document.getElementById(CONFIG.SELECTORS.OPTIONS_CONTAINER);
                const options = container ? container.querySelectorAll('.answer-option') : [];
                if (options[index] && !options[index].disabled) {
                    options[index].click();
                }
            },
            onEnter: () => {
                const confirmMulti = document.getElementById('btnConfirmMulti');
                const confirmMatch = document.getElementById('btnConfirmMatch');
                const confirmOpen = document.getElementById('btnConfirmOpen');

                if (confirmMulti && !confirmMulti.classList.contains('hidden') && !confirmMulti.disabled) {
                    confirmMulti.click();
                } else if (confirmMatch && !confirmMatch.classList.contains('hidden') && !confirmMatch.disabled) {
                    confirmMatch.click();
                } else if (confirmOpen && !confirmOpen.classList.contains('hidden') && !confirmOpen.disabled) {
                    confirmOpen.click();
                } else {
                    const nextBtn = document.getElementById(CONFIG.SELECTORS.NEXT_BTN);
                    if (nextBtn && !nextBtn.disabled) {
                        nextBtn.click();
                    }
                }
            }
        });
    }

    /**
     * Bind global functions for HTML access
     */
    bindGlobalEvents() {
        window.goHome = () => this.showScreen(CONFIG.SCREENS.HOME);
        window.backToSetup = () => this.showScreen(CONFIG.SCREENS.COUNT);
        window.attemptCloseQuiz = () => this.attemptCloseQuiz();
        window.setSliderValue = (val) => this.setSliderValue(val);
        window.startQuizFromSlider = () => this.startQuizFromSlider();
        window.previousQuestion = () => this.navigateQuestion(-1);
        window.nextQuestion = () => this.navigateQuestion(1);
        window.restartQuiz = () => this.restartQuiz();
        window.selectSubject = (id) => this.selectSubject(id);
        window.selectTimeMode = (mode) => this.selectTimeMode(mode);
        window.selectCorrectionMode = (mode) => this.selectCorrectionMode(mode);
        window.startReview = (filter) => this.startReview(filter);
        window.exitReview = () => this.exitReview();
        window.showFinishConfirmation = () => this.showFinishConfirmation();
        window.hideFinishConfirmation = () => this.hideFinishConfirmation();
        window.confirmFinish = () => this.confirmFinish();
        window.evaluateOpenAnswer = (points) => this.evaluateOpenAnswer(points);
        window.toggleFlag = () => this.toggleFlag();
        window.toggleShuffle = (checked) => this.toggleShuffle(checked);
        window.toggleGrill = () => this.toggleGrill();
        window.handleLocalQuizUpload = (event) => this.handleLocalQuizUpload(event);
        window.handlePersistentUpload = () => this.handlePersistentUpload();
        window.openWorkshop = () => this.openWorkshop();
        window.attemptCloseWorkshop = () => this.attemptCloseWorkshop();
    }

    /**
     * Screen Navigation Helper
     */
    showScreen(screenId) {
        showScreen(screenId);
        if (screenId === CONFIG.SCREENS.COUNT) {
            this.setQuizHash(this.setupHash);
        } else if (screenId === CONFIG.SCREENS.PACK) {
            const fileId = this.activePack?.fileId;
            this.setQuizHash(fileId ? makeQuizHash(fileId, { pack: true }) : '');
        } else if (screenId === CONFIG.SCREENS.HOME || screenId === CONFIG.SCREENS.WORKSHOP) {
            this.setQuizHash('');
        }
        // Stop timer if leaving quiz screen (except to results)
        if (screenId !== CONFIG.SCREENS.QUIZ && screenId !== CONFIG.SCREENS.RESULTS) {
            this.stopTimer();
        }
    }

    setQuizHash(hash) {
        this.currentQuizHash = hash;
        const url = new URL(window.location.href);
        if (url.hash !== hash && (hash || isQuizHash(url.hash))) {
            url.hash = hash;
            history.replaceState(history.state, '', url);
        }
    }

    openLinkedQuiz() {
        const hash = window.location.hash;
        if (this.currentQuizHash === hash) return;
        if (!isQuizHash(hash)) {
            if (this.currentQuizHash) this.showScreen(CONFIG.SCREENS.HOME);
            return;
        }

        const route = parseQuizHash(hash);
        const quiz = route && this.catalogQuestions.get(route.fileId);
        if (!quiz && !this.catalogReady) return;

        const slug = route?.subQuizSlug;
        const isSubQuiz = slug && (!route.pack || slug !== ALL_PACK_QUESTIONS);
        const requestedSlugs = route?.subQuizSlugs ?? (isSubQuiz ? [slug] : []);
        let selection = [];
        if (quiz && requestedSlugs.length) {
            const links = route.pack ? quiz.subQuizLinks : getSubQuizLinks(quiz.subQuizzes, { legacy: true });
            selection = [...links].filter(([, candidate]) => requestedSlugs.includes(candidate)).map(([name]) => name);
        }
        if (!quiz || (route.pack && !quiz.subQuizzes.size) || requestedSlugs.length !== selection.length) {
            this.showScreen(CONFIG.SCREENS.HOME);
            document.getElementById('quiz-link-status').textContent = 'This quiz link is unavailable.';
            return;
        }

        this.openQuiz(
            { ...quiz.metadata, originalFileName: quiz.metadata.name },
            quiz.questions,
            {
                fileId: route.fileId,
                subQuizzes: quiz.subQuizzes,
                subQuizLinks: quiz.subQuizLinks,
                selection: route.pack && !slug && !route.subQuizSlugs ? null : selection
            }
        );
    }

    /**
     * Workshop Navigation
     */
    openWorkshop() {
        this.activePack = null;
        this.showScreen(CONFIG.SCREENS.WORKSHOP);
        if (window.WorkshopManager) {
            window.WorkshopManager.init();
        }
    }

    editWorkshop() {
        const questions = this.activePack?.questions ?? this.state.allQuestions;
        const subject = this.activePack?.subject ?? this.state.currentSubject;
        if (!questions.length || !window.WorkshopManager) return;
        this.showScreen(CONFIG.SCREENS.WORKSHOP);
        if (this.activePack?.returnScreen === CONFIG.SCREENS.WORKSHOP) return;

        const { originalFileName, fileHandle, ...metadata } = subject;
        window.WorkshopManager.init();
        window.WorkshopManager.loadQuestions(questions, originalFileName, fileHandle, metadata);
    }

    attemptCloseWorkshop() {
        if (window.WorkshopManager && window.WorkshopManager.hasUnsavedContent()) {
            if (confirm("You have entered content in the Workshop. Are you sure you want to exit? Your progress will be lost.")) {
                window.WorkshopManager.reset();
                this.showScreen(CONFIG.SCREENS.HOME);
            }
        } else {
            if (window.WorkshopManager) {
                window.WorkshopManager.reset();
            }
            this.showScreen(CONFIG.SCREENS.HOME);
        }
    }

    /**
     * Load subjects and their question counts
     */
    async loadSubjects() {
        const container = document.getElementById(CONFIG.SELECTORS.SUBJECT_CONTAINER);
        container.innerHTML = `
            <div id="loadingSpinner" class="catalog-status" role="status">
                <div class="spinner-border" aria-hidden="true"></div>
                <div>Loading quizzes…</div>
            </div>
        `;

        const status = container.querySelector('#loadingSpinner');
        const categoryGrids = new Map();
        const quizFiles = await fetchManifest();

        await Promise.all(quizFiles.map(async (fileId, index) => {
            const data = await fetchQuiz(fileId);
            if (!data) return;

            const { metadata, questions } = parseQuizData(data, fileId);
            if (!Array.isArray(questions)) {
                console.error(`Invalid question list in quiz file ${fileId}`);
                return;
            }

            const subQuizzes = getSubQuizzes(questions);
            this.catalogQuestions.set(fileId, { metadata, questions, subQuizzes, subQuizLinks: getSubQuizLinks(subQuizzes) });
            if (!this.state.subjects.find(subject => subject.id === metadata.id)) {
                this.state.subjects.push(metadata);
            }
            this.state.subjectQuestionsCount[metadata.id] = questions.length;

            const category = metadata.category || 'Other';
            let grid = categoryGrids.get(category);
            if (!grid) {
                const section = document.createElement('div');
                section.className = 'category-section';

                const header = document.createElement('div');
                header.className = 'category-header';
                header.innerHTML = '<span class="category-title"></span><span class="section-line"></span>';
                header.firstElementChild.textContent = category;

                grid = document.createElement('div');
                grid.className = 'subjects-grid';
                section.append(header, grid);
                categoryGrids.set(category, grid);
            }

            // Keep the manifest order even when downloads finish out of order.
            const nextCard = Array.from(grid.children).find(card => Number(card.dataset.catalogIndex) > index);
            const card = renderSubjectCard(grid, metadata, questions.length, () => this.selectSubject(metadata.id, fileId), subQuizzes.size);
            card.dataset.catalogIndex = index;
            if (nextCard) grid.insertBefore(card, nextCard);

            const section = grid.parentElement;
            if (grid.firstElementChild === card) {
                section.dataset.catalogIndex = index;
                const nextSection = Array.from(container.children)
                    .find(element => Number(element.dataset.catalogIndex) > index);
                container.insertBefore(section, nextSection ?? status);
            }
            if (parseQuizHash(window.location.hash)?.fileId === fileId) this.openLinkedQuiz();
        }));

        const shuffleButton = document.getElementById('btn-shuffle');
        if (this.catalogQuestions.size > 0) {
            status.remove();
            if (shuffleButton) shuffleButton.disabled = false;
        } else {
            status.textContent = 'No quizzes could be loaded.';
        }
    }

    isItalian() {
        const question = this.state.questions[this.getRealQuestionIndex()];
        const subject = this.state.currentSubject;
        return (question?.origin?.language || subject?.language || subject?.lang) === 'IT';
    }

    startShuffle() {
        if (!this.catalogQuestions.size) return;
        const questions = [];
        for (const [fileId, quiz] of this.catalogQuestions) {
            for (const original of quiz.questions) {
                const question = { ...original };
                delete question._shuffledOptions;
                question.origin = {
                    quiz_id: fileId,
                    quiz_name: quiz.metadata.name,
                    question_id: original.id,
                    language: quiz.metadata.language || quiz.metadata.lang || 'EN'
                };
                if (quiz.subQuizzes.size) question.origin.sub_quiz_name = getSubQuizName(original);
                question.id = questions.length + 1;
                questions.push(question);
            }
        }
        this.activePack = null;
        this.prepareQuiz({ id: 'shuffle', name: 'Shuffle', icon: '🔀', language: 'EN', lang: 'EN', category: 'Mixed' }, questions);
    }

    prepareQuiz(subject, questions, { subQuizName, setupHash = '' } = {}) {
        this.setupHash = setupHash;
        for (const button of document.querySelectorAll('.setup-share-button')) {
            button.classList.toggle('hidden', !this.setupHash);
            button.textContent = 'Copy quiz link';
        }
        document.getElementById('setup-share-status').textContent = '';
        document.getElementById('setup-share-url').classList.add('hidden');
        this.state.currentSubject = { ...subject };
        this.state.allQuestions = structuredClone(questions);
        this.state.questions = [...this.state.allQuestions];
        document.getElementById('selfAssessmentOption').classList.toggle(
            'hidden', !questions.some(question => question.type === 'open')
        );
        this.state.flaggedQuestions.clear();
        const detail = subQuizName ? ` › ${subQuizName}` : '';
        for (const id of [CONFIG.SELECTORS.SELECTED_SUBJECT_TITLE, CONFIG.SELECTORS.QUIZ_SUBJECT_TITLE]) {
            const title = document.getElementById(id);
            title.textContent = subject.name;
            if (detail) {
                const subQuizTitle = document.createElement('span');
                subQuizTitle.className = 'sub-quiz-title-detail';
                subQuizTitle.textContent = detail;
                title.append(subQuizTitle);
            }
        }
        this.setupSlider();
        this.showScreen(CONFIG.SCREENS.COUNT);
    }

    async copyQuizLink() {
        if (!this.setupHash) return;
        const hash = this.setupHash;
        const url = new URL(window.location.href);
        url.hash = hash;
        const status = document.getElementById('setup-share-status');
        try {
            await navigator.clipboard.writeText(url.href);
            if (this.setupHash !== hash) return;
            for (const button of document.querySelectorAll('.setup-share-button')) {
                button.textContent = 'Link copied';
            }
            status.textContent = 'Quiz link copied.';
        } catch {
            if (this.setupHash !== hash) return;
            const input = document.getElementById('setup-share-url');
            input.value = url.href;
            input.classList.remove('hidden');
            input.focus();
            input.select();
            status.textContent = 'Copy the selected quiz link.';
        }
    }

    openQuiz(subject, questions, {
        fileId, subQuizzes = getSubQuizzes(questions), subQuizLinks, selection = null,
        returnScreen = CONFIG.SCREENS.HOME
    } = {}) {
        this.activePack = null;
        document.getElementById('quiz-link-status').textContent = '';
        if (!subQuizzes.size) {
            this.prepareQuiz(subject, questions, { setupHash: fileId ? makeQuizHash(fileId) : '' });
            return;
        }

        const selected = new Set(selection ?? []);
        this.activePack = { subject, questions, fileId, subQuizzes, subQuizLinks, returnScreen, selected, selecting: false };
        document.getElementById('quizPackTitle').textContent = subject.name;
        const grid = document.getElementById('quizPackSubQuizzes');
        grid.replaceChildren();
        for (const [name, group] of subQuizzes) {
            const chapter = document.createElement('div');
            chapter.className = 'pack-chapter';
            const selectionLabel = document.createElement('label');
            selectionLabel.className = 'pack-chapter-selector';
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.value = name;
            checkbox.setAttribute('aria-label', `Select ${name}`);
            checkbox.addEventListener('change', () => {
                if (checkbox.checked) selected.add(name);
                else selected.delete(name);
                this.updatePackSelection();
            });
            selectionLabel.append(checkbox);
            chapter.append(selectionLabel);
            renderSubjectCard(chapter, { ...subject, name, icon: '📝' }, group.length, () => this.setupPackQuiz([name]));
            grid.append(chapter);
        }
        this.updatePackSelectionVisibility();
        this.updatePackSelection();
        if (selection) this.setupPackQuiz(selection);
        else this.showPack();
    }

    togglePackSelection() {
        this.activePack.selecting = !this.activePack.selecting;
        this.updatePackSelectionVisibility();
    }

    updatePackSelectionVisibility() {
        const { selecting } = this.activePack;
        const button = document.getElementById('btnTogglePackSelection');
        button.textContent = selecting ? 'Hide selection' : 'Select chapters';
        button.setAttribute('aria-expanded', String(selecting));
        document.getElementById('packSelectionControls').classList.toggle('hidden', !selecting);
        document.getElementById('quizPackSubQuizzes').classList.toggle('pack-selection-active', selecting);
    }

    updatePackSelection() {
        const { selected, subQuizzes } = this.activePack;
        const count = [...selected].reduce((total, name) => total + subQuizzes.get(name).length, 0);
        document.getElementById('packSelectionCount').textContent = `${formatQuestionCount(count)} selected`;
        document.getElementById('btnPlaySelected').disabled = !count;
        document.getElementById('btnSelectPackChapters').textContent =
            selected.size === subQuizzes.size ? 'Clear selection' : 'Select all';
        for (const checkbox of document.querySelectorAll('#quizPackSubQuizzes input')) {
            checkbox.checked = selected.has(checkbox.value);
        }
    }

    togglePackChapters() {
        const { selected, subQuizzes } = this.activePack;
        const allSelected = selected.size === subQuizzes.size;
        selected.clear();
        if (!allSelected) for (const name of subQuizzes.keys()) selected.add(name);
        this.updatePackSelection();
    }

    playSelectedPackChapters() {
        const { selected, subQuizzes } = this.activePack;
        if (!selected.size) return;
        this.setupPackQuiz([...subQuizzes.keys()].filter(name => selected.has(name)));
    }

    showPack() {
        this.showScreen(CONFIG.SCREENS.PACK);
        document.getElementById('quizPackTitle').focus();
    }

    setupPackQuiz(names) {
        const { subject, questions, fileId, subQuizzes, subQuizLinks } = this.activePack;
        const [name] = names;
        const single = names.length === 1;
        const subset = names.length > 1 && names.length < subQuizzes.size;
        const selected = new Set(names);
        const selectedQuestions = subset ? questions.filter(question => selected.has(getSubQuizName(question))) : questions;
        const setupHash = fileId ? makeQuizHash(fileId, {
            pack: true,
            subQuizSlug: single ? subQuizLinks.get(name) : ALL_PACK_QUESTIONS,
            subQuizSlugs: subset ? names.map(chapter => subQuizLinks.get(chapter)) : undefined
        }) : '';
        this.prepareQuiz(subject, single ? subQuizzes.get(name) : selectedQuestions, {
            subQuizName: single ? name : subset ? formatSubQuizCount(names.length) : undefined,
            setupHash
        });
    }

    leaveSetup() {
        if (this.activePack) this.showPack();
        else this.showScreen(CONFIG.SCREENS.HOME);
    }

    closePack() {
        const returnScreen = this.activePack.returnScreen;
        this.activePack = null;
        this.showScreen(returnScreen);
    }

    async selectSubject(subjectId, fileId = subjectId) {
        try {
            const catalogId = this.catalogQuestions.has(fileId) ? fileId : [...this.catalogQuestions]
                .find(([, quiz]) => quiz.metadata.id === subjectId)?.[0];
            const data = this.catalogQuestions.get(catalogId) ?? await fetchQuiz(fileId);
            if (!data) throw new Error('Failed to load questions');

            const { metadata, questions } = parseQuizData(data, fileId);
            this.openQuiz({ ...metadata, originalFileName: metadata.name }, questions, {
                fileId: catalogId, subQuizzes: data.subQuizzes, subQuizLinks: data.subQuizLinks
            });
        } catch (error) {
            console.error('Error selecting subject:', error);
            alert('Failed to load questions for this subject.');
        }
    }

    async handlePersistentUpload() {
        if (!window.showOpenFilePicker) {
            document.getElementById('local-file-input').click();
            return;
        }

        try {
            const [handle] = await window.showOpenFilePicker({
                types: [{
                    description: 'Recall JSON Files',
                    accept: { 'application/json': ['.json'] }
                }],
                multiple: false
            });

            await this.openQuizFile(await handle.getFile(), handle);

        } catch (err) {
            if (err.name === 'AbortError') return;
            console.error("Local Quiz Upload Error:", err);
            alert("Error loading file: " + err.message);
        }
    }

    async handleLocalQuizUpload(event) {
        const input = event.target;
        const file = input.files[0];
        if (!file) return;
        input.value = '';
        try {
            await this.openQuizFile(file);
        } catch (err) {
            console.error("Local Quiz Upload Error:", err);
            alert("Invalid Quiz File: " + err.message);
        }
    }

    async openQuizFile(file, fileHandle = null) {
        const content = (await file.text()).trim();
        if (!content) throw new Error('The selected file is empty.');
        const data = JSON.parse(content);
        const questions = validateQuizFile(data);
        const name = data.metadata?.name || file.name.replace(/\.[^/.]+$/, '');
        const subject = data.metadata ?? { id: 'local', icon: '📁', color: '#3b82f6', bg: '#eff6ff', lang: 'EN' };
        this.openQuiz({ ...subject, name, fileHandle, originalFileName: file.name }, questions);
    }

    setupSlider() {
        const total = this.state.questions.length;
        const slider = document.getElementById(CONFIG.SELECTORS.SLIDER);
        const input = document.getElementById(CONFIG.SELECTORS.SLIDER_VALUE);
        const maxLabel = document.getElementById(CONFIG.SELECTORS.MAX_QUESTIONS_LABEL);

        slider.max = total;
        input.max = total;

        const defaultVal = total;
        slider.value = defaultVal;
        input.value = defaultVal;
        maxLabel.textContent = total;

        this.updateSliderUI(defaultVal);

        slider.oninput = (e) => this.updateSliderUI(e.target.value);

        input.oninput = (e) => {
            if (e.target.value !== '') {
                slider.value = e.target.value;
                this.updateSliderUI(e.target.value, false);
            }
        };

        input.onblur = () => {
            let val = parseInt(input.value);
            if (isNaN(val) || val < 1) val = 1;
            if (val > total) val = total;
            this.setSliderValue(val);
        };

        input.onkeydown = (e) => {
            if (e.key === 'Enter') input.blur();
        };

        input.addEventListener('touchend', () => input.focus());
    }

    updateSliderUI(value, updateInput = true) {
        const val = parseInt(value);
        const total = this.state.questions.length;

        if (updateInput) {
            document.getElementById(CONFIG.SELECTORS.SLIDER_VALUE).value = val;
        }

        const minutes = Math.ceil((val * 90) / 60);
        const timeText = minutes < 1 ? "< 1 min" : `${minutes} min`;
        document.getElementById(CONFIG.SELECTORS.TIME_ESTIMATE).innerHTML = `⏱️ ~${timeText}`;

        const countBtns = document.querySelector('.slider-wrapper .preset-buttons').querySelectorAll('.preset-btn');
        countBtns.forEach(btn => btn.classList.remove('active'));

        if (val === 10 && countBtns[0]) countBtns[0].classList.add('active');
        else if (val === 50 && countBtns[1]) countBtns[1].classList.add('active');
        else if (val === total && val !== 10 && val !== 50 && countBtns[2]) countBtns[2].classList.add('active');
    }

    setSliderValue(preset) {
        const total = this.state.questions.length;
        const val = (preset === 'max') ? total : Math.min(preset, total);
        const slider = document.getElementById(CONFIG.SELECTORS.SLIDER);
        slider.value = val;
        this.updateSliderUI(val);
    }

    selectTimeMode(mode) {
        this.state.timeMode = mode;
        document.getElementById(CONFIG.SELECTORS.BTN_TIME_NONE).classList.toggle('active', mode === 'none');
        document.getElementById(CONFIG.SELECTORS.BTN_TIME_STOPWATCH).classList.toggle('active', mode === 'stopwatch');
        document.getElementById(CONFIG.SELECTORS.BTN_TIME_TIMER).classList.toggle('active', mode === 'timer');

        const timerInput = document.getElementById(CONFIG.SELECTORS.TIMER_INPUT_CONTAINER);
        if (mode === 'timer') {
            timerInput.classList.remove('slider-dimmed');
        } else {
            timerInput.classList.add('slider-dimmed');
        }
    }

    setupTimerInput() {
        const slider = document.getElementById(CONFIG.SELECTORS.TIMER_SLIDER);
        const input = document.getElementById(CONFIG.SELECTORS.TIMER_VALUE_DISPLAY);

        const updateTimerUI = (val, updateInput = true) => {
            if (this.state.timeMode !== 'timer') this.selectTimeMode('timer');
            if (updateInput) input.value = val;
            this.state.timerDuration = parseInt(val);
        };

        slider.oninput = (e) => updateTimerUI(e.target.value);
        input.oninput = (e) => {
            if (e.target.value !== '') {
                slider.value = e.target.value;
                updateTimerUI(e.target.value, false);
            }
        };
        input.onblur = () => {
            let val = parseInt(input.value);
            if (isNaN(val) || val < 1) val = 1;
            if (val > 60) val = 60;
            input.value = val;
            slider.value = val;
            updateTimerUI(val, false);
        };
        input.onkeydown = (e) => {
            if (e.key === 'Enter') input.blur();
        };
        input.value = this.state.timerDuration;
    }

    selectCorrectionMode(mode) {
        this.state.correctionMode = mode;
        document.getElementById(CONFIG.SELECTORS.BTN_CORRECTION_INSTANT).classList.toggle('active', mode === 'instant');
        document.getElementById(CONFIG.SELECTORS.BTN_CORRECTION_FINAL).classList.toggle('active', mode === 'final');

        const desc = document.getElementById(CONFIG.SELECTORS.CORRECTION_DESC);
        if (mode === 'instant') {
            desc.textContent = "Instant feedback after each answer.";
        } else {
            desc.textContent = "Review answers only after the quiz.";
        }
    }

    startQuizFromSlider() {
        const slider = document.getElementById(CONFIG.SELECTORS.SLIDER);
        this.startQuiz(parseInt(slider.value));
    }

    startQuiz(count) {
        const questionsToUse = (this.state.allQuestions && this.state.allQuestions.length > 0)
            ? [...this.state.allQuestions]
            : [...this.state.questions];

        if (!questionsToUse.length) return;
        count = Number.isFinite(count) ? Math.max(1, Math.floor(count)) : questionsToUse.length;
        const shuffled = (this.state.shuffleQuestions || this.state.currentSubject?.id === 'shuffle') ? shuffleArray(questionsToUse) : questionsToUse;
        this.state.totalQuestions = Math.min(count, shuffled.length);
        this.state.questions = shuffled.slice(0, this.state.totalQuestions);

        this.state.currentQuestionIndex = 0;
        this.state.correctAnswers = 0;
        this.state.wrongAnswers = 0;
        this.state.allAnswers = new Array(this.state.totalQuestions).fill(null);
        this.state.quizCompleted = false;
        this.state.isReviewing = false;
        this.state.reviewIndices = [];
        this.state.originalTotalQuestions = null;
        this.state.skippedAnswers = 0;
        this.state.flaggedQuestions.clear();

        if (this.state.correctionMode === 'final') {
            document.getElementById(CONFIG.SELECTORS.CORRECT_COUNT).parentElement.classList.add('hidden');
            document.getElementById(CONFIG.SELECTORS.WRONG_COUNT).parentElement.classList.add('hidden');
        } else {
            document.getElementById(CONFIG.SELECTORS.CORRECT_COUNT).parentElement.classList.remove('hidden');
            document.getElementById(CONFIG.SELECTORS.WRONG_COUNT).parentElement.classList.remove('hidden');
        }
        document.getElementById(CONFIG.SELECTORS.CORRECT_COUNT).textContent = '0';
        document.getElementById(CONFIG.SELECTORS.WRONG_COUNT).textContent = '0';

        this.startTimerLogic();
        this.showScreen(CONFIG.SCREENS.QUIZ);

        this.renderNavigator();
        this.loadQuestion();

        const nav = document.getElementById(CONFIG.SELECTORS.NAVIGATOR);
        if (nav) nav.scrollLeft = 0;

        this.initGrill();
        this.renderGrill();
    }

    startTimerLogic() {
        this.stopTimer();
        const display = document.getElementById(CONFIG.SELECTORS.TIME_DISPLAY);
        display.classList.remove('hidden');

        if (this.state.timeMode === 'none') {
            display.classList.add('hidden');
            return;
        }

        if (this.state.timeMode === 'stopwatch') {
            this.state.elapsedTime = 0;
            display.textContent = "00:00";
            this.state.timerInterval = setInterval(() => {
                this.state.elapsedTime++;
                display.textContent = formatTime(this.state.elapsedTime);
            }, 1000);
        } else if (this.state.timeMode === 'timer') {
            this.state.remainingTime = this.state.timerDuration * 60;
            display.textContent = formatTime(this.state.remainingTime);
            this.state.timerInterval = setInterval(() => {
                this.state.remainingTime--;
                display.textContent = formatTime(this.state.remainingTime);
                if (this.state.remainingTime <= 0) {
                    this.finishQuiz(true);
                }
            }, 1000);
        }
    }

    stopTimer() {
        if (this.state.timerInterval) {
            clearInterval(this.state.timerInterval);
            this.state.timerInterval = null;
        }
    }

    finishQuiz(isTimeOut = false) {
        this.state.quizCompleted = true;
        this.stopTimer();
        this.showResults(isTimeOut);
    }

    updateProgressBar() {
        if (this.state.isReviewing) {
            const currentProgress = this.state.currentQuestionIndex + 1;
            updateProgressBar(currentProgress, this.state.totalQuestions);
        } else {
            const answeredCount = this.state.allAnswers.filter(a => a !== null).length;
            updateProgressBar(answeredCount, this.state.totalQuestions);
        }
    }

    getRealQuestionIndex(viewIndex = this.state.currentQuestionIndex) {
        if (this.state.isReviewing && this.state.reviewIndices && this.state.reviewIndices.length > 0) {
            return this.state.reviewIndices[viewIndex];
        }
        return viewIndex;
    }

    loadQuestion({ resetScroll = true } = {}) {
        if (resetScroll) document.querySelector('.quiz-scroll-area').scrollTop = 0;
        const realIndex = this.getRealQuestionIndex();
        const question = this.state.questions[realIndex];
        const savedAnswer = this.state.allAnswers[realIndex];

        let displayCurrent = this.state.currentQuestionIndex + 1;
        let displayTotal = this.state.totalQuestions;

        document.getElementById(CONFIG.SELECTORS.CURRENT_QUESTION).textContent = displayCurrent;
        document.getElementById(CONFIG.SELECTORS.TOTAL_QUESTIONS).textContent = displayTotal;
        document.getElementById(CONFIG.SELECTORS.QUESTION_ID).innerHTML = `ID <span class="id-val">${question.id}</span>`;

        if (this.state.isReviewing) {
            const timeDisplay = document.getElementById(CONFIG.SELECTORS.TIME_DISPLAY);
            if (timeDisplay) timeDisplay.classList.add('hidden');
        }

        this.updateProgressBar();

        let qText = question.question || '';
        qText = qText.replace(/</g, '&lt;').replace(/>/g, '&gt;');
        qText = qText.replace(/```[a-z]*\n([\s\S]*?)```/g, (match, p1) => {
            return `<div class="code-block">${p1}</div>`;
        });

        const isItalian = this.isItalian();
        let hintText = '';
        switch (question.type) {
            case 'multiple':
                hintText = isItalian ? 'Seleziona UNA risposta:' : 'Select ONE answer:';
                break;
            case 'multiselect':
                hintText = isItalian ? 'Seleziona UNA o PIÙ risposte:' : 'Select ONE or MORE answers:';
                break;
            case 'boolean':
                hintText = isItalian ? 'Seleziona Vero o Falso:' : 'Select True or False:';
                break;
            case 'match':
                hintText = isItalian ? 'Collega le coppie:' : 'Match the pairs:';
                break;
            case 'open':
                hintText = isItalian ? 'Scrivi la tua risposta:' : 'Type your answer and then click on "Confirm Answer":';
                break;
        }
        if (hintText) {
            qText += `<div class="question-instruction" style="font-size: 0.85rem; color: var(--text-muted, #64748b); margin-top: 8px; font-weight: normal;">${hintText}</div>`;
        }

        document.getElementById(CONFIG.SELECTORS.QUESTION_TEXT).innerHTML = qText;
        const sourceName = this.activePack?.subject.name ?? question.origin?.quiz_name;
        const subQuizName = this.activePack ? getSubQuizName(question) : question.origin?.sub_quiz_name;
        if (sourceName) {
            const origin = document.createElement('div');
            origin.className = 'question-origin';
            origin.textContent = subQuizName ? `${sourceName} › ${subQuizName}` : sourceName;
            document.getElementById(CONFIG.SELECTORS.QUESTION_TEXT).prepend(origin);
        }

        this.renderOptions(question);
        document.getElementById('openAnswerStatus').classList.add('hidden');

        document.getElementById(CONFIG.SELECTORS.PREV_BTN).disabled = (this.state.currentQuestionIndex === 0);

        const nextBtn = document.getElementById(CONFIG.SELECTORS.NEXT_BTN);
        if (this.state.currentQuestionIndex === this.state.totalQuestions - 1) {
            nextBtn.textContent = this.state.isReviewing ? 'Finish Review' : 'Finish Quiz';
            nextBtn.onclick = () => {
                if (this.state.isReviewing) this.exitReview();
                else this.showFinishConfirmation();
            };
        } else {
            nextBtn.textContent = 'Next';
            nextBtn.onclick = () => this.navigateQuestion(1);
        }

        nextBtn.disabled = this.state.quizCompleted && !this.state.isReviewing;

        if (this.state.isReviewing) {
            if (savedAnswer) {
                this.showAnswerState(savedAnswer, question, true);
            } else {
                this.showAnswerState({ selectedValue: null, isCorrect: false }, question, true);
            }
        } else if (savedAnswer !== null) {
            this.showAnswerState(savedAnswer, question, false);
        } else {
            document.getElementById(CONFIG.SELECTORS.EXPLANATION).classList.add('hidden');
        }

        const flagBtn = document.getElementById('btnFlagQuestion');
        if (this.state.correctionMode === 'final' && !this.state.quizCompleted && !this.state.isReviewing) {
            flagBtn.classList.remove('hidden');
            const isFlagged = this.state.flaggedQuestions.has(realIndex);
            if (isFlagged) {
                flagBtn.classList.add('active');
                flagBtn.querySelector('svg').setAttribute('fill', '#f59e0b');
            } else {
                flagBtn.classList.remove('active');
                flagBtn.querySelector('svg').setAttribute('fill', 'none');
            }
        } else {
            flagBtn.classList.add('hidden');
        }

        this.updateNavigator();

        document.getElementById(CONFIG.SELECTORS.BTN_CLOSE).classList.toggle('hidden', this.state.isReviewing);
        document.getElementById(CONFIG.SELECTORS.BTN_REVIEW_BACK).classList.toggle('hidden', !this.state.isReviewing);
    }

    renderOptions(question) {
        const container = document.getElementById(CONFIG.SELECTORS.OPTIONS_CONTAINER);
        container.innerHTML = '';

        if (question.type === 'open') {
            const textarea = document.createElement('textarea');
            textarea.className = 'open-answer-input';
            textarea.placeholder = 'Insert your answer here...';
            const savedAnswer = this.state.allAnswers[this.state.currentQuestionIndex];
            if (savedAnswer && savedAnswer.selectedValue !== undefined) {
                textarea.value = savedAnswer.selectedValue;
            }
            textarea.oninput = (e) => this.handleOpenAnswer(e.target.value, question);
            container.appendChild(textarea);

            if (this.state.correctionMode === 'instant' && !this.state.isReviewing && !this.state.quizCompleted) {
                const confirmBtn = document.createElement('button');
                confirmBtn.className = 'btn btn-primary full-width';
                confirmBtn.style.marginTop = '16px';
                confirmBtn.id = 'btnConfirmOpen';
                confirmBtn.textContent = 'Confirm Answer';
                confirmBtn.onclick = () => this.confirmOpenAnswer(question);

                if (savedAnswer && (savedAnswer.confirmed || savedAnswer.evaluating)) {
                    confirmBtn.classList.add('hidden');
                }

                container.appendChild(confirmBtn);
            }
            return;
        }

        if (question.type === 'match') {
            const grid = document.createElement('div');
            grid.className = 'match-grid';

            question.pairs.forEach((pair, idx) => {
                const row = document.createElement('div');
                row.className = 'match-row';

                const leftDiv = document.createElement('div');
                leftDiv.className = 'match-left';
                leftDiv.textContent = pair.left;

                const select = document.createElement('select');
                select.className = 'match-select';
                select.dataset.pairIdx = idx;

                const defaultOpt = document.createElement('option');
                defaultOpt.value = "";
                defaultOpt.textContent = "Select...";
                select.appendChild(defaultOpt);

                question.options.forEach(opt => {
                    const optionEl = document.createElement('option');
                    optionEl.value = opt.value;
                    optionEl.textContent = opt.text;
                    select.appendChild(optionEl);
                });

                const savedAnswer = this.state.allAnswers[this.state.currentQuestionIndex];
                if (savedAnswer && savedAnswer.selectedValue && savedAnswer.selectedValue[idx]) {
                    select.value = savedAnswer.selectedValue[idx];
                }

                select.onchange = (e) => this.handleMatchOptionSelect(idx, e.target.value, question);

                row.appendChild(leftDiv);
                row.appendChild(select);
                grid.appendChild(row);
            });

            container.appendChild(grid);

            if (this.state.correctionMode === 'instant' && !this.state.isReviewing && !this.state.quizCompleted) {
                const confirmBtn = document.createElement('button');
                confirmBtn.className = 'btn btn-primary full-width';
                confirmBtn.style.marginTop = '16px';
                confirmBtn.id = 'btnConfirmMatch';
                confirmBtn.textContent = 'Confirm Answer';
                confirmBtn.onclick = () => this.confirmMatchAnswer(question);

                const savedAnswer = this.state.allAnswers[this.state.currentQuestionIndex];
                if (savedAnswer && savedAnswer.confirmed) {
                    confirmBtn.classList.add('hidden');
                }

                container.appendChild(confirmBtn);
            }
            return;
        }

        let options = [];
        this.currentOptions = [];

        if (question.type === 'multiple' || question.type === 'multiselect') {
            if (!question._shuffledOptions) {
                question._shuffledOptions = shuffleArray([...question.options]);
            }
            options = question._shuffledOptions;
        } else if (question.type === 'boolean') {
            const isItalian = this.isItalian();
            const labels = isItalian ? ['Vero', 'Falso'] : ['True', 'False'];

            options = [
                { text: labels[0], value: 1 },
                { text: labels[1], value: 0 }
            ];
        }

        this.currentOptions = options;

        options.forEach((opt, idx) => {
            const btn = document.createElement('button');
            btn.className = 'answer-option';

            let displayText = (question.type === 'multiple' || question.type === 'multiselect') ? opt : opt.text;
            let value = (question.type === 'multiple' || question.type === 'multiselect') ? question.options.indexOf(opt) : opt.value;

            btn.innerHTML = `<span>${displayText}</span>`;

            if (question.type === 'multiselect') {
                btn.onclick = () => this.handleMultiOptionSelect(value, question);
            } else {
                btn.onclick = () => this.handleOptionSelect(value, question);
            }
            container.appendChild(btn);
        });

        if (question.type === 'multiselect' && this.state.correctionMode === 'instant' && !this.state.isReviewing && !this.state.quizCompleted) {
            const savedAnswer = this.state.allAnswers[this.state.currentQuestionIndex];
            const confirmBtn = document.createElement('button');
            confirmBtn.className = 'btn btn-primary full-width';
            confirmBtn.style.marginTop = '16px';
            confirmBtn.id = 'btnConfirmMulti';
            confirmBtn.textContent = 'Confirm Answer';
            confirmBtn.onclick = () => this.confirmMultiAnswer(question);

            if (savedAnswer && savedAnswer.confirmed) {
                confirmBtn.classList.add('hidden');
            }

            container.appendChild(confirmBtn);
        }
    }

    handleOpenAnswer(value, question) {
        if (this.state.isReviewing) return;
        const currentAnswer = this.state.allAnswers[this.state.currentQuestionIndex] || {};
        this.state.allAnswers[this.state.currentQuestionIndex] = {
            selectedValue: value,
            isCorrect: currentAnswer.isCorrect || false,
            isPartiallyCorrect: currentAnswer.isPartiallyCorrect || false,
            confirmed: currentAnswer.confirmed || false,
            evaluating: currentAnswer.evaluating || false
        };
        this.updateNavigator();
        this.updateProgressBar();

        if (this.state.correctionMode === 'instant' && this.state.allAnswers[this.state.currentQuestionIndex].confirmed) {
            this.showAnswerState(this.state.allAnswers[this.state.currentQuestionIndex], question, false);
        }
    }

    evaluateOpenAnswer(points) {
        const realIndex = this.getRealQuestionIndex();
        const answer = this.state.allAnswers[realIndex];
        const question = this.state.questions[realIndex];
        if (!answer || this.isUngradedQuestion(question)) return;

        answer.evaluating = false;
        answer.confirmed = true;
        answer.points = points;
        answer.isCorrect = (points === 1);
        
        this.state.correctAnswers = this.state.allAnswers.filter((a, i) => this.isQuestionAnswered(i) && a?.isCorrect).length;
        this.state.wrongAnswers = this.state.allAnswers.filter((a, i) => this.isQuestionAnswered(i) && !a?.isCorrect).length;
        document.getElementById(CONFIG.SELECTORS.CORRECT_COUNT).textContent = this.state.correctAnswers;
        document.getElementById(CONFIG.SELECTORS.WRONG_COUNT).textContent = this.state.wrongAnswers;
        this.showAnswerState(answer, question, false);
        document.getElementById(CONFIG.SELECTORS.NEXT_BTN).disabled = false;
        this.updateNavigator();
        this.updateProgressBar();
    }

    confirmOpenAnswer(question) {
        const index = this.state.currentQuestionIndex;
        const answer = this.state.allAnswers[index];
        if (!answer || (!answer.selectedValue || !answer.selectedValue.trim())) {
            const isItalian = this.isItalian();
            const alertMsg = isItalian
                ? "Per favore, inserisci almeno una lettera prima di confermare."
                : "Please type at least one letter before confirming.";
            alert(alertMsg);
            return;
        }
        answer.evaluating = this.state.selfAssessment;
        answer.confirmed = !this.state.selfAssessment;
        this.showAnswerState(answer, question, false);
        this.updateNavigator();
        this.updateProgressBar();
    }

    arraysEqualAsSets(a, b) {
        if (!a || !b) return false;
        if (a.length !== b.length) return false;
        const setA = new Set(a);
        return b.every(item => setA.has(item));
    }

    handleMultiOptionSelect(value, question) {
        if (this.state.isReviewing || (this.state.correctionMode === 'instant' && this.state.allAnswers[this.state.currentQuestionIndex] && this.state.allAnswers[this.state.currentQuestionIndex].confirmed)) return;

        let currentAnswer = this.state.allAnswers[this.state.currentQuestionIndex];
        if (!currentAnswer) {
            currentAnswer = { selectedValue: [], isCorrect: false, confirmed: false };
            this.state.allAnswers[this.state.currentQuestionIndex] = currentAnswer;
        }

        const idx = currentAnswer.selectedValue.indexOf(value);
        if (idx > -1) {
            currentAnswer.selectedValue.splice(idx, 1);
        } else {
            currentAnswer.selectedValue.push(value);
        }

        if (this.state.correctionMode === 'final') {
            currentAnswer.isCorrect = this.arraysEqualAsSets(currentAnswer.selectedValue, question.answer);
            this.showAnswerState(currentAnswer, question, false);
            document.getElementById(CONFIG.SELECTORS.NEXT_BTN).disabled = currentAnswer.selectedValue.length === 0;
            this.updateNavigator();
            this.updateProgressBar();
        } else {
            this.showAnswerState(currentAnswer, question, false);
            document.getElementById(CONFIG.SELECTORS.NEXT_BTN).disabled = false;
        }
    }

    confirmMultiAnswer(question) {
        const index = this.state.currentQuestionIndex;
        const answer = this.state.allAnswers[index];
        if (!answer || !answer.selectedValue || answer.selectedValue.length === 0) return;

        answer.isCorrect = this.arraysEqualAsSets(answer.selectedValue, question.answer);
        answer.confirmed = true;

        if (answer.isCorrect) {
            this.state.correctAnswers++;
            document.getElementById(CONFIG.SELECTORS.CORRECT_COUNT).textContent = this.state.correctAnswers;
        } else {
            this.state.wrongAnswers++;
            document.getElementById(CONFIG.SELECTORS.WRONG_COUNT).textContent = this.state.wrongAnswers;
        }

        this.showAnswerState(answer, question, false);
        document.getElementById(CONFIG.SELECTORS.NEXT_BTN).disabled = false;
        this.updateNavigator();
        this.updateProgressBar();
    }

    handleMatchOptionSelect(pairIdx, value, question) {
        if (this.state.isReviewing || (this.state.correctionMode === 'instant' && this.state.allAnswers[this.state.currentQuestionIndex] && this.state.allAnswers[this.state.currentQuestionIndex].confirmed)) return;

        let currentAnswer = this.state.allAnswers[this.state.currentQuestionIndex];
        if (!currentAnswer) {
            currentAnswer = { selectedValue: {}, isCorrect: false, confirmed: false };
            this.state.allAnswers[this.state.currentQuestionIndex] = currentAnswer;
        }

        currentAnswer.selectedValue[pairIdx] = value;
        const allSelected = question.pairs.every((_, idx) => currentAnswer.selectedValue[idx]);

        if (this.state.correctionMode === 'final') {
            currentAnswer.isCorrect = question.pairs.every((pair, idx) => currentAnswer.selectedValue[idx] === pair.answer);
            this.showAnswerState(currentAnswer, question, false);
            document.getElementById(CONFIG.SELECTORS.NEXT_BTN).disabled = !allSelected;
            this.updateNavigator();
            this.updateProgressBar();
        } else {
            this.showAnswerState(currentAnswer, question, false);
        }
    }

    confirmMatchAnswer(question) {
        const index = this.state.currentQuestionIndex;
        const answer = this.state.allAnswers[index];
        if (!answer || !answer.selectedValue) return;

        const allSelected = question.pairs.every((_, idx) => answer.selectedValue[idx]);
        if (!allSelected) return;

        answer.isCorrect = question.pairs.every((pair, idx) => answer.selectedValue[idx] === pair.answer);
        answer.confirmed = true;

        if (answer.isCorrect) {
            this.state.correctAnswers++;
            document.getElementById(CONFIG.SELECTORS.CORRECT_COUNT).textContent = this.state.correctAnswers;
        } else {
            this.state.wrongAnswers++;
            document.getElementById(CONFIG.SELECTORS.WRONG_COUNT).textContent = this.state.wrongAnswers;
        }

        this.showAnswerState(answer, question, false);
        document.getElementById(CONFIG.SELECTORS.NEXT_BTN).disabled = false;
        this.updateNavigator();
        this.updateProgressBar();
    }

    handleOptionSelect(selectedValue, question) {
        if (this.state.isReviewing || (this.state.correctionMode === 'instant' && this.state.allAnswers[this.state.currentQuestionIndex] !== null)) return;

        if (this.state.correctionMode === 'final') {
            const currentAnswer = this.state.allAnswers[this.state.currentQuestionIndex];
            if (currentAnswer && currentAnswer.selectedValue === selectedValue) {
                this.state.allAnswers[this.state.currentQuestionIndex] = null;
                this.showAnswerState({ selectedValue: null, isCorrect: false }, question, false);
                this.updateNavigator();
                this.updateProgressBar();
                return;
            }
        }

        const isCorrect = (selectedValue === question.answer);

        if (this.state.correctionMode === 'instant') {
            if (!this.state.allAnswers[this.state.currentQuestionIndex]) {
                if (isCorrect) {
                    this.state.correctAnswers++;
                    document.getElementById(CONFIG.SELECTORS.CORRECT_COUNT).textContent = this.state.correctAnswers;
                } else {
                    this.state.wrongAnswers++;
                    document.getElementById(CONFIG.SELECTORS.WRONG_COUNT).textContent = this.state.wrongAnswers;
                }
            }
        }

        this.state.allAnswers[this.state.currentQuestionIndex] = { selectedValue, isCorrect };
        this.showAnswerState({ selectedValue, isCorrect }, question, false);
        document.getElementById(CONFIG.SELECTORS.NEXT_BTN).disabled = false;
        this.updateNavigator();
        this.updateProgressBar();
    }

    showAnswerState(answerData, question, forceShowFeedback = false) {
        const container = document.getElementById(CONFIG.SELECTORS.OPTIONS_CONTAINER);
        let showFeedback = forceShowFeedback || this.state.quizCompleted;

        if (this.state.correctionMode === 'instant') {
            if (question.type === 'multiple' || question.type === 'boolean') {
                showFeedback = true;
            } else {
                showFeedback = showFeedback || (answerData && answerData.confirmed);
            }
        }

        if (question.type === 'open') {
            const textarea = container.querySelector('.open-answer-input');
            const confirmBtn = container.querySelector('#btnConfirmOpen');
            if (textarea) {
                textarea.disabled = this.state.isReviewing || this.state.quizCompleted || (answerData && (answerData.confirmed || answerData.evaluating));
                if (answerData && answerData.selectedValue !== null && textarea.value !== answerData.selectedValue) {
                    textarea.value = answerData.selectedValue;
                }
            }
            if (confirmBtn && answerData && (answerData.confirmed || answerData.evaluating)) confirmBtn.classList.add('hidden');
            const status = document.getElementById('openAnswerStatus');
            const ungraded = showFeedback && this.isUngradedQuestion(question)
                && this.isQuestionAnswered(this.getRealQuestionIndex());
            status.classList.toggle('hidden', !ungraded);
            status.textContent = ungraded ? (this.isItalian() ? 'Non valutato' : 'Not graded') : '';
        } else if (question.type === 'match') {
            const selects = container.querySelectorAll('.match-select');
            const confirmBtn = container.querySelector('#btnConfirmMatch');
            if (confirmBtn && answerData && (answerData.confirmed || answerData.evaluating)) confirmBtn.classList.add('hidden');

            selects.forEach((select) => {
                let pairIdx = select.dataset.pairIdx;
                let pair = question.pairs[pairIdx];
                let isSelected = answerData && answerData.selectedValue && answerData.selectedValue[pairIdx];
                let isCorrectChoice = isSelected && answerData.selectedValue[pairIdx] === pair.answer;

                select.disabled = this.state.isReviewing || this.state.quizCompleted || (this.state.correctionMode === 'instant' && answerData && answerData.confirmed);

                select.classList.remove('correct', 'wrong');
                if (showFeedback) {
                    if (isCorrectChoice) {
                        select.classList.add('correct');
                    } else if (isSelected) {
                        select.classList.add('wrong');
                    }

                    if (!isCorrectChoice) {
                        const correctOpt = question.options.find(o => o.value === pair.answer);
                        if (correctOpt && !select.parentNode.querySelector('.match-hint')) {
                            const hint = document.createElement('div');
                            hint.className = 'match-hint';
                            hint.innerHTML = `<strong>Correct:</strong> ${correctOpt.text}`;
                            select.parentNode.appendChild(hint);
                        }
                    }
                }
            });
        } else {
            const confirmMultiBtn = container.querySelector('#btnConfirmMulti');
            if (confirmMultiBtn && answerData && answerData.confirmed) confirmMultiBtn.classList.add('hidden');

            const buttons = container ? container.querySelectorAll('.answer-option') : [];
            buttons.forEach((btn, idx) => {
                let isDisabled = false;
                if (showFeedback) {
                    isDisabled = true;
                } else if (this.state.correctionMode === 'instant') {
                    if (question.type === 'multiselect') {
                        isDisabled = answerData && answerData.confirmed;
                    } else {
                        isDisabled = answerData && answerData.selectedValue !== undefined && answerData.selectedValue !== null;
                    }
                }

                btn.disabled = isDisabled;
                if (!isDisabled) {
                    btn.className = 'answer-option';
                }

                let btnValue;
                if (question.type === 'multiple' || question.type === 'multiselect') {
                    const displayedOpt = this.currentOptions[idx];
                    btnValue = question.options.indexOf(displayedOpt);
                } else {
                    btnValue = this.currentOptions[idx].value;
                }

                btn.classList.remove('correct', 'wrong', 'selected');

                let isSelected = false;
                if (question.type === 'multiselect') {
                    isSelected = answerData && answerData.selectedValue && answerData.selectedValue.includes(btnValue);
                } else {
                    isSelected = answerData && answerData.selectedValue === btnValue;
                }

                if (showFeedback) {
                    if (question.type === 'multiselect') {
                        let isCorrectOption = question.answer.includes(btnValue);
                        if (isCorrectOption) btn.classList.add('correct');
                        else if (isSelected && !isCorrectOption) btn.classList.add('wrong');
                    } else {
                        if (btnValue === question.answer) btn.classList.add('correct');
                        else if (isSelected && !answerData.isCorrect) btn.classList.add('wrong');
                        else if (isSelected && answerData.isCorrect) btn.classList.add('correct');
                    }
                } else {
                    if (isSelected) btn.classList.add('selected');
                }
            });
        }

        const badge = document.getElementById('qStatusBadge');
        if (badge) {
            let hasAnswered = answerData && answerData.selectedValue !== undefined && answerData.selectedValue !== null;
            if (showFeedback && hasAnswered) {
                badge.classList.remove('hidden', 'correct', 'wrong', 'partial');
                if (answerData.isCorrect) {
                    badge.classList.add('correct');
                    badge.textContent = 'Correct';
                } else if (answerData.isPartiallyCorrect) {
                    badge.classList.add('partial');
                    badge.textContent = 'Partial';
                } else {
                    badge.classList.add('wrong');
                    badge.textContent = 'Incorrect';
                }
            } else {
                badge.classList.add('hidden');
            }
        }
        const exp = document.getElementById(CONFIG.SELECTORS.EXPLANATION);
        if (exp) {
            const isEvaluating = this.state.selfAssessment && answerData && (
                answerData.evaluating || 
                (this.state.isReviewing && question.type === 'open' && !answerData.confirmed && answerData.selectedValue && typeof answerData.selectedValue === 'string' && answerData.selectedValue.trim() !== '')
            );
            if ((showFeedback || isEvaluating) && (question.explanation || isEvaluating)) {
                exp.className = 'callout';
                let expText = question.explanation ? `<strong>Explanation:</strong> ${question.explanation}` : `<strong>Ideal Answer:</strong> (No explanation provided)`;
                exp.innerHTML = expText;
                
                if (isEvaluating) {
                    const isItalian = this.isItalian();
                    const promptText = isItalian ? 'In base alla spiegazione sopra, come valuti la tua risposta?' : 'Based on the explanation above, how did you do?';
                    const correctLabel = isItalian ? 'Corretta' : 'Correct';
                    const incorrectLabel = isItalian ? 'Errata' : 'Incorrect';

                    const evalUI = document.createElement('div');
                    evalUI.className = 'self-eval-container';
                    evalUI.innerHTML = `
                        <div class="self-eval-prompt">${promptText}</div>
                        <div class="self-eval-buttons">
                            <button class="btn-eval btn-eval-incorrect" onclick="evaluateOpenAnswer(0)">
                                <span class="icon">✗</span> ${incorrectLabel}
                            </button>
                            <button class="btn-eval btn-eval-correct" onclick="evaluateOpenAnswer(1)">
                                <span class="icon">✓</span> ${correctLabel}
                            </button>
                        </div>
                    `;
                    exp.appendChild(evalUI);
                }
                exp.classList.remove('hidden');
            } else {
                exp.classList.add('hidden');
                exp.innerHTML = '';
            }
        }
    }

    navigateQuestion(direction) {
        const newIndex = this.state.currentQuestionIndex + direction;
        if (newIndex >= 0 && newIndex < this.state.totalQuestions) {
            this.state.currentQuestionIndex = newIndex;
            this.loadQuestion();
        } else if (direction > 0 && newIndex === this.state.totalQuestions) {
            if (this.state.isReviewing) this.exitReview();
            else this.showFinishConfirmation();
        }
    }

    attemptCloseQuiz() {
        if (this.state.quizCompleted) {
            this.showScreen(CONFIG.SCREENS.COUNT);
            return;
        }
        this.showConfirmation('exit');
    }

    isUngradedQuestion(question) {
        return !this.state.selfAssessment && question.type === 'open';
    }

    isQuestionAnswered(index) {
        const ans = this.state.allAnswers[index];
        if (!ans) return false;
        const q = this.state.questions[index];
        if (!q) return false;

        if (ans.selectedValue === null || ans.selectedValue === undefined) return false;

        if (q.type === 'multiselect') {
            if (!Array.isArray(ans.selectedValue) || ans.selectedValue.length === 0) return false;
            if (this.state.correctionMode === 'instant' && !ans.confirmed) return false;
        } else if (q.type === 'match') {
            if (typeof ans.selectedValue !== 'object' || ans.selectedValue === null) return false;
            const totalPairs = q.pairs ? q.pairs.length : 0;
            const selectedPairs = Object.keys(ans.selectedValue).length;
            if (selectedPairs < totalPairs) return false;
            if (this.state.correctionMode === 'instant' && !ans.confirmed) return false;
        } else if (q.type === 'open') {
            if (typeof ans.selectedValue === 'string' && ans.selectedValue.trim() === '') return false;
            if (this.state.correctionMode === 'instant' && !ans.confirmed) return false;
        }
        return true;
    }

    getUnansweredCount() {
        let count = 0;
        for (let i = 0; i < this.state.totalQuestions; i++) {
            if (!this.isQuestionAnswered(i)) {
                count++;
            }
        }
        return count;
    }

    showConfirmation(action = 'finish') {
        if (this.state.isReviewing && action === 'finish') {
            this.exitReview();
            return;
        }
        this.state.pendingConfirmationAction = action;
        const modal = document.getElementById('confirmationModal');
        const title = modal.querySelector('.modal-title');
        const text = modal.querySelector('.modal-text');
        const unansweredWarning = document.getElementById('modalUnansweredWarning');
        const unansweredText = document.getElementById('modalUnansweredText');
        const isItalian = this.isItalian();

        if (action === 'exit') {
            title.textContent = isItalian ? 'Uscire dal quiz?' : 'Exit Quiz?';
            text.textContent = isItalian ? 'Sei sicuro di voler uscire? I tuoi progressi andranno persi.' : 'Are you sure you want to exit and lose the current progress?';
            if (unansweredWarning) unansweredWarning.classList.add('hidden');
        } else {
            title.textContent = isItalian ? 'Concludere il quiz?' : 'Finish Quiz?';
            text.textContent = isItalian 
                ? "Sei sicuro di voler concludere il quiz? Non potrai modificare le tue risposte dopo l'invio." 
                : "Are you sure you want to finish the quiz? You can't change your answers after submitting.";

            const unansweredCount = this.getUnansweredCount();
            if (unansweredCount > 0 && unansweredWarning && unansweredText) {
                if (isItalian) {
                    unansweredText.textContent = unansweredCount === 1 
                        ? '1 domanda senza risposta rimasta' 
                        : `${unansweredCount} domande senza risposta rimaste`;
                } else {
                    unansweredText.textContent = unansweredCount === 1 
                        ? '1 unanswered question remaining' 
                        : `${unansweredCount} unanswered questions remaining`;
                }
                unansweredWarning.classList.remove('hidden');
            } else if (unansweredWarning) {
                unansweredWarning.classList.add('hidden');
            }
        }
        modal.classList.remove('hidden');
    }

    showFinishConfirmation() { this.showConfirmation('finish'); }
    hideFinishConfirmation() {
        document.getElementById('confirmationModal').classList.add('hidden');
        this.state.pendingConfirmationAction = null;
    }

    confirmFinish() {
        const action = this.state.pendingConfirmationAction;
        this.hideFinishConfirmation();
        if (action === 'exit') this.showScreen(CONFIG.SCREENS.COUNT);
        else this.finishQuiz();
    }

    jumpToQuestion(index) {
        this.state.currentQuestionIndex = index;
        this.loadQuestion();
    }

    toggleFlag() {
        if (this.state.correctionMode !== 'final' || this.state.quizCompleted) return;
        const idx = this.getRealQuestionIndex();
        if (this.state.flaggedQuestions.has(idx)) this.state.flaggedQuestions.delete(idx);
        else this.state.flaggedQuestions.add(idx);
        this.loadQuestion({ resetScroll: false });
        this.updateNavigator();
    }

    renderNavigator() {
        const nav = document.getElementById(CONFIG.SELECTORS.NAVIGATOR);
        nav.innerHTML = '';
        for (let i = 0; i < this.state.totalQuestions; i++) {
            const dot = document.createElement('div');
            dot.className = 'nav-dot';
            let displayNum = i + 1;
            if (this.state.isReviewing && this.state.reviewIndices && this.state.reviewIndices[i] !== undefined) {
                displayNum = this.state.reviewIndices[i] + 1;
            }
            dot.textContent = displayNum;
            dot.id = `nav-dot-${i}`;
            dot.onclick = () => this.jumpToQuestion(i);
            nav.appendChild(dot);
        }
    }

    updateNavigator() {
        for (let i = 0; i < this.state.totalQuestions; i++) {
            const dot = document.getElementById(`nav-dot-${i}`);
            if (!dot) continue;
            const realIndex = this.getRealQuestionIndex(i);
            dot.className = 'nav-dot';
            dot.removeAttribute('style');
            if (i === this.state.currentQuestionIndex) dot.classList.add('current');
            const ungradedQuestion = this.isUngradedQuestion(this.state.questions[realIndex]);
            const ungraded = ungradedQuestion && this.isQuestionAnswered(realIndex);
            const ans = ungradedQuestion && !ungraded ? null : this.state.allAnswers[realIndex];
            const label = `Go to question ${dot.textContent}`;
            dot.setAttribute('aria-label', ungraded ? `${label}, not graded` : label);
            if (ans) {
                if (ungraded) dot.classList.add('answered-neutral');
                else if (this.state.correctionMode === 'final' && !this.state.quizCompleted && !this.state.isReviewing) dot.classList.add('answered-neutral');
                else if (this.state.questions[realIndex].type === 'open' && ans.evaluating) dot.classList.add('answered-neutral');
                else if (this.state.questions[realIndex].type === 'open' && !ans.confirmed) dot.classList.add('answered-neutral');
                else { if (ans.isCorrect) dot.classList.add('answered-correct'); else if (ans.isPartiallyCorrect) dot.classList.add('answered-partial'); else dot.classList.add('answered-wrong'); }
            } else if (this.state.quizCompleted) dot.classList.add('answered-skipped');
            if (this.state.flaggedQuestions.has(realIndex)) dot.classList.add('flagged');
        }
        const currentDot = document.getElementById(`nav-dot-${this.state.currentQuestionIndex}`);
        if (currentDot) currentDot.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        this.updateGrill();
    }

    isDesktop() { return window.matchMedia('(min-width: 1100px)').matches; }

    initGrill() {
        this.grillVisible = true;
        const grill = document.getElementById('quizGrill');
        const navContainer = document.getElementById('navigatorContainer');
        const toggleBtn = document.getElementById('btnToggleGrill');
        if (!this.isDesktop()) return;
        if (grill) grill.classList.remove('grill-hidden');
        if (navContainer) navContainer.classList.add('grill-active');
        if (toggleBtn) toggleBtn.classList.add('active');
    }

    renderGrill() {
        const map = document.getElementById('grillQuestionMap');
        if (!map) return;
        map.innerHTML = '';
        for (let i = 0; i < this.state.totalQuestions; i++) {
            const dot = document.createElement('button');
            dot.className = 'grill-dot';
            dot.id = `grill-dot-${i}`;
            let displayNum = i + 1;
            if (this.state.isReviewing && this.state.reviewIndices && this.state.reviewIndices[i] !== undefined) {
                displayNum = this.state.reviewIndices[i] + 1;
            }
            dot.textContent = displayNum;
            dot.setAttribute('aria-label', `Go to question ${displayNum}`);
            dot.onclick = () => this.jumpToQuestion(i);
            map.appendChild(dot);
        }
        this.updateGrill();
    }

    updateGrill() {
        const map = document.getElementById('grillQuestionMap');
        if (!map) return;
        let answeredCount = 0;
        for (let i = 0; i < this.state.totalQuestions; i++) {
            const dot = document.getElementById(`grill-dot-${i}`);
            if (!dot) continue;
            const realIndex = this.getRealQuestionIndex(i);
            const ungradedQuestion = this.isUngradedQuestion(this.state.questions[realIndex]);
            const ungraded = ungradedQuestion && this.isQuestionAnswered(realIndex);
            const ans = ungradedQuestion && !ungraded ? null : this.state.allAnswers[realIndex];
            dot.className = 'grill-dot';
            if (i === this.state.currentQuestionIndex) dot.classList.add('grill-dot-current');
            const label = `Go to question ${dot.textContent}`;
            dot.setAttribute('aria-label', ungraded ? `${label}, not graded` : label);
            if (ans) {
                answeredCount++;
                if (ungraded) dot.classList.add('grill-dot-answered');
                else if (this.state.correctionMode === 'final' && !this.state.quizCompleted && !this.state.isReviewing) dot.classList.add('grill-dot-answered');
                else if (this.state.questions[realIndex].type === 'open' && (ans.evaluating || !ans.confirmed)) dot.classList.add('grill-dot-answered');
                else { if (ans.isCorrect) dot.classList.add('grill-dot-correct'); else if (ans.isPartiallyCorrect) dot.classList.add('grill-dot-partial'); else dot.classList.add('grill-dot-wrong'); }
            }
            if (this.state.flaggedQuestions.has(realIndex)) dot.classList.add('flagged');
        }
        const countEl = document.getElementById('grillCompletedCount');
        if (countEl) {
            if (this.state.isReviewing) {
                const currentPos = this.state.currentQuestionIndex + 1;
                countEl.textContent = `${currentPos} / ${this.state.totalQuestions}`;
            } else {
                countEl.textContent = `${answeredCount} / ${this.state.totalQuestions}`;
            }
        }
        const currentGrillDot = document.getElementById(`grill-dot-${this.state.currentQuestionIndex}`);
        if (currentGrillDot) currentGrillDot.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    toggleGrill() {
        if (!this.isDesktop()) return;
        const grill = document.getElementById('quizGrill');
        const navContainer = document.getElementById('navigatorContainer');
        const toggleBtn = document.getElementById('btnToggleGrill');
        this.grillVisible = !this.grillVisible;
        if (this.grillVisible) {
            grill.classList.remove('grill-hidden');
            navContainer.classList.add('grill-active');
            if (toggleBtn) toggleBtn.classList.add('active');
        } else {
            grill.classList.add('grill-hidden');
            navContainer.classList.remove('grill-active');
            if (toggleBtn) toggleBtn.classList.remove('active');
        }
    }

    showResults(isTimeOut = false) {
        this.stopTimer();
        let correctCount = 0;
        let wrongCount = 0;
        let skippedCount = 0;
        let ungradedCount = 0;
        let gradableCount = 0;

        for (let i = 0; i < this.state.totalQuestions; i++) {
            const ungraded = this.isUngradedQuestion(this.state.questions[i]);
            if (!ungraded) gradableCount++;
            if (this.isQuestionAnswered(i)) {
                const ans = this.state.allAnswers[i];
                if (ungraded) {
                    ungradedCount++;
                } else if (ans && ans.isCorrect) {
                    correctCount++;
                } else {
                    wrongCount++;
                }
            } else {
                skippedCount++;
            }
        }

        this.state.correctAnswers = correctCount;
        this.state.wrongAnswers = wrongCount;
        this.state.skippedAnswers = skippedCount;

        const percent = gradableCount ? Math.round((this.state.correctAnswers / gradableCount) * 100) : null;
        document.getElementById('scorePercentage').textContent = percent === null ? '—' : `${percent}%`;
        document.getElementById('scoreLabel').textContent = percent === null ? 'No score' : 'Score';
        document.getElementById('ungradedStat').classList.toggle('hidden', !ungradedCount);
        document.getElementById('ungradedResult').textContent = ungradedCount;
        document.getElementById('totalQuestionsResult').textContent = this.state.totalQuestions;
        document.getElementById('correctResult').textContent = this.state.correctAnswers;
        document.getElementById('wrongResult').textContent = this.state.wrongAnswers;

        const skippedEl = document.getElementById('skippedResult');
        if (skippedEl) skippedEl.textContent = this.state.skippedAnswers;

        const hasPendingOpen = this.state.selfAssessment && this.state.questions.some((q, idx) => {
            if (q.type !== 'open') return false;
            const ans = this.state.allAnswers[idx];
            return !ans || !ans.confirmed;
        });
        const autoEvalNote = document.getElementById('resultsAutoEvalNote');
        const autoEvalText = document.getElementById('resultsAutoEvalText');

        if (hasPendingOpen && autoEvalNote && autoEvalText) {
            const isItalian = this.isItalian();
            autoEvalText.textContent = isItalian 
                ? "Autovaluta le risposte alle domande aperte durante la revisione per aggiornare il tuo punteggio finale."
                : "Review your open-ended questions to self-evaluate your answers and update your final score.";
            autoEvalNote.classList.remove('hidden');
        } else if (autoEvalNote) {
            autoEvalNote.classList.add('hidden');
        }

        document.getElementById(CONFIG.SELECTORS.BTN_REVIEW).classList.remove('hidden');
        const btnWrong = document.getElementById('btnReviewWrong');
        const actionableCount = this.state.wrongAnswers + this.state.skippedAnswers;
        if (actionableCount > 0) {
            btnWrong.classList.remove('hidden');
            btnWrong.textContent = 'Review Wrong';
        } else btnWrong.classList.add('hidden');

        const title = document.getElementById('resultTitle');
        const msg = document.getElementById('resultMessage');
        const ring = document.getElementById('scoreRing');
        let color = 'var(--primary)';

        if (isTimeOut) {
            title.textContent = "Time's Up!";
            msg.textContent = "You ran out of time.";
            color = 'var(--error)';
        } else if (percent === null) {
            title.textContent = 'Quiz complete';
            msg.textContent = 'This session had no graded questions.';
            color = 'var(--border)';
        } else if (percent === 100) {
            title.textContent = "Perfect Score!";
            msg.textContent = "Incredible! You didn't miss a single question.";
            color = 'var(--success)';
        } else if (percent >= 80) {
            title.textContent = "Great Job!";
            msg.textContent = "You have a strong command of this subject.";
            color = 'var(--success)';
        } else if (percent >= 50) {
            title.textContent = "Good Effort";
            msg.textContent = "You passed, but there is still room for improvement.";
            color = '#f59e0b';
        } else {
            title.textContent = "Keep Practicing";
            msg.textContent = "Don't give up. Review the material and try again.";
            color = 'var(--error)';
        }

        const circumference = 440;
        const offset = circumference - ((percent ?? 0) / 100 * circumference);
        ring.style.strokeDashoffset = circumference;
        ring.style.stroke = color;

        const timeBadge = document.getElementById(CONFIG.SELECTORS.TIME_RESULT_BADGE);
        if (this.state.timeMode !== 'none') {
            timeBadge.classList.remove('hidden');
            let displayedTime = "00:00";
            if (this.state.timeMode === 'stopwatch') displayedTime = formatTime(this.state.elapsedTime);
            else {
                const totalSeconds = this.state.timerDuration * 60;
                const left = Math.max(0, this.state.remainingTime);
                displayedTime = formatTime(totalSeconds - left);
            }
            document.getElementById(CONFIG.SELECTORS.TIME_RESULT).textContent = displayedTime;
        } else timeBadge.classList.add('hidden');

        setTimeout(() => { ring.style.strokeDashoffset = offset; }, 100);
        this.showScreen(CONFIG.SCREENS.RESULTS);
    }

    restartQuiz() {
        this.state.allAnswers = new Array(this.state.totalQuestions).fill(null);
        this.state.currentQuestionIndex = 0;
        this.state.correctAnswers = 0;
        this.state.wrongAnswers = 0;
        this.state.quizCompleted = false;
        this.state.questions.forEach(q => { delete q._shuffledOptions; });
        this.startQuiz(this.state.totalQuestions);
    }

    startReview(filter = 'all') {
        this.state.isReviewing = true;
        this.state.currentQuestionIndex = 0;
        if (filter === 'wrong') {
            this.state.reviewIndices = this.state.allAnswers
                .map((ans, idx) => {
                    if (this.isUngradedQuestion(this.state.questions[idx])) return this.isQuestionAnswered(idx) ? -1 : idx;
                    const isOpen = this.state.questions[idx].type === 'open';
                    if (isOpen) {
                        if (ans && ans.confirmed) return ans.isCorrect ? -1 : idx;
                        return idx;
                    }
                    return ((!ans || !ans.isCorrect) ? idx : -1);
                })
                .filter(idx => idx !== -1);
        } else {
            this.state.reviewIndices = this.state.questions.map((_, idx) => idx);
        }
        if (!this.state.reviewIndices.length) {
            this.state.isReviewing = false;
            return;
        }
        this.state.originalTotalQuestions = this.state.totalQuestions;
        this.state.totalQuestions = this.state.reviewIndices.length;

        document.getElementById(CONFIG.SELECTORS.CORRECT_COUNT).parentElement.classList.remove('hidden');
        document.getElementById(CONFIG.SELECTORS.WRONG_COUNT).parentElement.classList.remove('hidden');
        document.getElementById(CONFIG.SELECTORS.CORRECT_COUNT).textContent = this.state.correctAnswers;
        document.getElementById(CONFIG.SELECTORS.WRONG_COUNT).textContent = this.state.wrongAnswers;

        const timeDisplay = document.getElementById(CONFIG.SELECTORS.TIME_DISPLAY);
        if (timeDisplay) timeDisplay.classList.add('hidden');

        this.renderNavigator();
        this.renderGrill();
        this.loadQuestion();
        this.showScreen(CONFIG.SCREENS.QUIZ);

        const nav = document.getElementById(CONFIG.SELECTORS.NAVIGATOR);
        if (nav) nav.scrollLeft = 0;
    }

    exitReview() {
        this.state.isReviewing = false;
        if (this.state.originalTotalQuestions) this.state.totalQuestions = this.state.originalTotalQuestions;
        this.showResults();
    }

    toggleShuffle(checked) { this.state.shuffleQuestions = checked; }
}

// Initialize on Load
document.addEventListener('DOMContentLoaded', () => {
    window.quizApp = new QuizApp();
});
