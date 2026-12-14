const releaseTabs = document.getElementById('releaseTabs');
const releasePanel = document.getElementById('releasePanel');
const releaseCards = document.getElementById('releaseCards');
const releaseNotes = document.getElementById('releaseNotes').closest('details');
const viewerState = history.state?.nebulaViewer ?? {};
/** Останавливает анимации открытых примеров. */
let disposeContent;

/**
 * Запоминает версию и состояние списка остальных изменений.
 * @returns {void}
 */
function saveViewerState() {
    history.replaceState({ ...history.state, nebulaViewer: viewerState }, '');
}

/**
 * Показывает все карточки версии на одной странице.
 * @param {object[]} cards Карточки и их примеры.
 * @returns {void}
 */
function showCards(cards) {
    disposeContent?.();
    releaseCards.replaceChildren();
    const cleanup = [];
    for (const card of cards) {
        const section = document.createElement('section');
        section.className = 'release-card';
        const title = document.createElement('h3');
        title.textContent = card.title;
        const description = document.createElement('p');
        description.className = 'muted';
        description.textContent = card.description;
        const body = document.createElement('div');
        section.append(title, description, body);
        releaseCards.appendChild(section);
        const stop = card.render(body);
        if (stop) cleanup.push(stop);
    }
    disposeContent = () => cleanup.forEach(stop => stop());
}

/**
 * Показывает карточки выбранной версии.
 * @param {object} release Версия витрины.
 * @param {number} releaseIndex Индекс версии.
 * @returns {void}
 */
function showRelease(release, releaseIndex) {
    document.getElementById('releaseTitle').textContent = release.title;
    document.getElementById('releaseSummary').textContent = release.summary;
    for (const [index, button] of Array.from(releaseTabs.children).entries()) {
        button.setAttribute('aria-selected', String(index === releaseIndex));
        button.tabIndex = index === releaseIndex ? 0 : -1;
    }
    releasePanel.setAttribute('aria-labelledby', `release-${release.version}`);
    const notes = release.notes.map(note => {
        const item = document.createElement('li');
        item.textContent = note;
        return item;
    });
    document.getElementById('releaseNotes').replaceChildren(...notes);
    viewerState.release = release.version;

    showCards(release.cards);
    saveViewerState();
}

const releases = window.nebulaDemoReleases;
for (const [index, release] of releases.entries()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = `release-${release.version}`;
    button.textContent = release.version;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', 'releasePanel');
    button.addEventListener('click', () => showRelease(release, index));
    releaseTabs.append(button);
}

releaseTabs.addEventListener('keydown', event => {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!direction) return;
    const tabs = Array.from(releaseTabs.children);
    const index = tabs.indexOf(event.target);
    if (index < 0) return;
    event.preventDefault();
    const next = tabs[(index + direction + tabs.length) % tabs.length];
    next.click();
    next.focus();
});

releaseNotes.open = viewerState.notesOpen === true;
releaseNotes.addEventListener('toggle', () => {
    viewerState.notesOpen = releaseNotes.open;
    saveViewerState();
});

const savedReleaseIndex = releases.findIndex(release => release.version === viewerState.release);
const initialReleaseIndex = savedReleaseIndex < 0 ? releases.length - 1 : savedReleaseIndex;
showRelease(releases[initialReleaseIndex], initialReleaseIndex);
