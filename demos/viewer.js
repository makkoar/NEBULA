const releaseTabs = document.getElementById('releaseTabs');
const releasePanel = document.getElementById('releasePanel');
const scenarioTabs = document.getElementById('scenarioTabs');
const scenarioBody = document.getElementById('scenarioBody');

function showScenario(release, scenarioIndex) {
    const scenario = release.scenarios[scenarioIndex];
    document.getElementById('scenarioTitle').textContent = scenario.title;
    document.getElementById('scenarioDescription').textContent = scenario.description;
    for (const [index, button] of Array.from(scenarioTabs.children).entries()) {
        button.setAttribute('aria-pressed', String(index === scenarioIndex));
    }

    scenarioBody.replaceChildren();
    scenario.render(scenarioBody);
}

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

    const buttons = release.scenarios.map((scenario, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = scenario.title;
        button.setAttribute('aria-controls', 'scenarioPanel');
        button.addEventListener('click', () => showScenario(release, index));
        return button;
    });
    scenarioTabs.replaceChildren(...buttons);
    scenarioTabs.hidden = buttons.length === 1;
    showScenario(release, 0);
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

const latestReleaseIndex = releases.length - 1;
showRelease(releases[latestReleaseIndex], latestReleaseIndex);
