import { By, until, type WebDriver, type WebElement } from 'selenium-webdriver';
import { DESKTOP_SMOKE_TIMEOUTS } from '../config';

const TEST_IDS = {
  appHeaderLogo: 'app-header-logo',
  newProjectInput: 'new-project-input',
  addProjectButton: 'add-project-btn',
  newTaskInput: 'new-task-input',
  addTaskButton: 'add-task-btn',
  activeTimerBanner: 'active-timer-banner',
  idleTimerBanner: 'active-timer-idle-banner',
  stopTimerButton: 'stop-timer-btn',
} as const;

const PROJECTS_LIST_CONTAINER_ID = 'projects-list-container';

const TEST_ID_PREFIXES = {
  projectItem: 'sidebar-project-',
  taskCard: 'root-task-card-',
  startButton: 'start-btn-',
} as const;

const byTestId = (testId: string): By => By.css(`[data-testid="${testId}"]`);
const byTestIdPrefix = (prefix: string): By => By.css(`[data-testid^="${prefix}"]`);

function toXPathLiteral(value: string): string {
  if (!value.includes("'")) {
    return `'${value}'`;
  }
  if (!value.includes('"')) {
    return `"${value}"`;
  }
  return `concat(${value
    .split("'")
    .map((part) => `'${part}'`)
    .join(", \"'\", ")})`;
}

export class TimeLogPage {
  constructor(private readonly driver: WebDriver) {}

  async waitForAppReady(): Promise<void> {
    await this.waitForVisible(byTestId(TEST_IDS.appHeaderLogo), 'app header logo');
  }

  async createProject(name: string): Promise<string> {
    const input = await this.waitForVisible(byTestId(TEST_IDS.newProjectInput), 'new project input');
    await input.clear();
    await input.sendKeys(name);

    const addButton = await this.waitForVisible(byTestId(TEST_IDS.addProjectButton), 'add project button');
    await this.waitForEnabled(addButton, 'add project button');
    await addButton.click();

    const projectItem = await this.waitForVisible(
      By.xpath(
        `//*[@id="${PROJECTS_LIST_CONTAINER_ID}"]` +
          `//*[starts-with(@data-testid, "${TEST_ID_PREFIXES.projectItem}")]` +
          `[.//*[normalize-space(text()) = ${toXPathLiteral(name)}]]`,
      ),
      'created project item',
    );
    await this.assertProjectRowName(projectItem, name);
    const testId = await this.readTestId(projectItem, 'project item');
    const projectId = this.stripTestIdPrefix(testId, TEST_ID_PREFIXES.projectItem);

    await projectItem.click();
    await this.waitForVisible(byTestId(TEST_IDS.newTaskInput), 'new task input');
    return projectId;
  }

  async createTask(name: string): Promise<string> {
    const input = await this.waitForVisible(byTestId(TEST_IDS.newTaskInput), 'new task input');
    await input.clear();
    await input.sendKeys(name);

    const addButton = await this.waitForVisible(byTestId(TEST_IDS.addTaskButton), 'add task button');
    await this.waitForEnabled(addButton, 'add task button');
    await addButton.click();

    const taskCard = await this.waitForVisible(
      byTestIdPrefix(TEST_ID_PREFIXES.taskCard),
      'created task card',
    );
    const testId = await this.readTestId(taskCard, 'task card');
    const taskId = this.stripTestIdPrefix(testId, TEST_ID_PREFIXES.taskCard);

    await this.waitForVisible(
      byTestId(`${TEST_ID_PREFIXES.startButton}${taskId}`),
      'task start button',
    );
    return taskId;
  }

  async startTimer(taskId: string): Promise<void> {
    const startButton = await this.waitForVisible(
      byTestId(`${TEST_ID_PREFIXES.startButton}${taskId}`),
      'task start button',
    );
    await startButton.click();
    await this.waitForVisible(byTestId(TEST_IDS.activeTimerBanner), 'active timer banner');
    await this.waitForVisible(byTestId(TEST_IDS.stopTimerButton), 'stop timer button');
  }

  async stopTimer(taskId: string): Promise<void> {
    const stopButton = await this.waitForVisible(byTestId(TEST_IDS.stopTimerButton), 'stop timer button');
    await stopButton.click();
    await this.waitForVisible(byTestId(TEST_IDS.idleTimerBanner), 'idle timer banner');
    await this.waitForVisible(
      byTestId(`${TEST_ID_PREFIXES.startButton}${taskId}`),
      'task start button after stop',
    );
  }

  private async waitForVisible(locator: By, description: string): Promise<WebElement> {
    const timeout = DESKTOP_SMOKE_TIMEOUTS.elementMs;
    const element = await this.driver.wait(
      until.elementLocated(locator),
      timeout,
      `Timed out after ${timeout}ms locating ${description}`,
    );
    return this.driver.wait(
      until.elementIsVisible(element),
      timeout,
      `Timed out after ${timeout}ms waiting for ${description} to be visible`,
    );
  }

  private async waitForEnabled(element: WebElement, description: string): Promise<WebElement> {
    const timeout = DESKTOP_SMOKE_TIMEOUTS.elementMs;
    return this.driver.wait(
      until.elementIsEnabled(element),
      timeout,
      `Timed out after ${timeout}ms waiting for ${description} to be enabled`,
    );
  }

  private async assertProjectRowName(projectItem: WebElement, expectedName: string): Promise<void> {
    const rowText = await projectItem.getText();
    const lines = rowText
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    if (!lines.includes(expectedName)) {
      throw new Error(
        `Expected project row "${expectedName}" to contain the created name, received "${rowText}"`,
      );
    }
  }

  private async readTestId(element: WebElement, description: string): Promise<string> {
    const testId = await element.getAttribute('data-testid');
    if (!testId) {
      throw new Error(`Missing data-testid on ${description}`);
    }
    return testId;
  }

  private stripTestIdPrefix(testId: string, prefix: string): string {
    if (!testId.startsWith(prefix)) {
      throw new Error(`Expected test id starting with "${prefix}", received "${testId}"`);
    }
    return testId.slice(prefix.length);
  }
}
