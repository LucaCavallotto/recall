/**
 * UI rendering and DOM manipulation
 */
import { CONFIG } from './config.js';

export const showScreen = (screenId) => {
    Object.values(CONFIG.SCREENS).forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add('hidden');
    });
    const target = document.getElementById(screenId);
    if (target) target.classList.remove('hidden');
};

export const formatQuestionCount = count => `${count} ${count === 1 ? 'Question' : 'Questions'}`;

export const formatSubQuizCount = count => `${count} ${count === 1 ? 'Sub-quiz' : 'Sub-quizzes'}`;

export const renderSubjectCard = (container, subject, count, onClick, subQuizCount = 0) => {
    const icon = subQuizCount ? '📁' : subject.icon || '📝';
    const color = subject.color || '#6b7280';
    const bg = subject.bg || '#f3f4f6';

    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'subject-card';
    card.style.setProperty('--card-color', color);
    card.style.setProperty('--card-bg-light', bg);

    card.onclick = onClick;

    card.innerHTML = `
        <span class="card-icon" aria-hidden="true"></span>
        <span class="card-content">
            <span class="card-title"></span>
            <span class="card-stats"></span>
        </span>
        <span class="card-action" aria-hidden="true">→</span>
    `;
    card.querySelector('.card-icon').textContent = icon;
    card.querySelector('.card-title').textContent = subject.name;
    card.querySelector('.card-stats').textContent = subQuizCount
        ? `${subQuizCount} ${subQuizCount === 1 ? 'Quiz' : 'Quizzes'}`
        : formatQuestionCount(count);
    if (subQuizCount) card.classList.add('subject-card-pack');
    container.appendChild(card);
    return card;
};

export const updateProgressBar = (answeredCount, total) => {
    const progress = total > 0 ? (answeredCount / total) * 100 : 0;
    const bar = document.getElementById(CONFIG.SELECTORS.PROGRESS_BAR);
    if (bar) bar.style.width = `${progress}%`;
};

export const showStatus = (element, msg, type) => {
    if (!element) return;
    element.innerHTML = msg;
    element.className = `workshop-status ${type}`;
    if (type === 'success') {
        setTimeout(() => {
            element.classList.add('hidden');
        }, 3000);
    }
};

export const hideStatus = (elements) => {
    elements.forEach(el => {
        if (el) el.classList.add('hidden');
    });
};

export const toggleActionButtons = (buttons, enabled) => {
    buttons.forEach(btn => {
        if (btn) btn.disabled = !enabled;
    });
};
