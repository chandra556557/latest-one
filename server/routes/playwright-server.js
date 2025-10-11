import express from 'express';
import PlaywrightServerClient from '../services/PlaywrightServerClient.js';

const router = express.Router();
const playwrightClient = new PlaywrightServerClient();

/**
 * @swagger
 * components:
 *   schemas:
 *     PlaywrightSession:
 *       type: object
 *       properties:
 *         contextId:
 *           type: string
 *           description: Browser context identifier
 *         pageId:
 *           type: string
 *           description: Page identifier
 *         browserType:
 *           type: string
 *           enum: [chromium, firefox, webkit]
 *           description: Browser type
 *     PlaywrightAction:
 *       type: object
 *       properties:
 *         action:
 *           type: string
 *           enum: [click, type, navigate, screenshot, evaluate]
 *           description: Action to perform
 *         selector:
 *           type: string
 *           description: CSS selector for element actions
 *         value:
 *           type: string
 *           description: Value for type actions or URL for navigate
 *         options:
 *           type: object
 *           description: Additional options for the action
 */

/**
 * @swagger
 * /api/playwright-server/health:
 *   get:
 *     summary: Check Playwright server health
 *     tags: [Playwright Server]
 *     responses:
 *       200:
 *         description: Server health status
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 connected:
 *                   type: boolean
 *                 serverResponse:
 *                   type: boolean
 *                 contexts:
 *                   type: number
 *                 pages:
 *                   type: number
 */
router.get('/health', async (req, res) => {
  try {
    const health = await playwrightClient.getServerHealth();
    res.json(health);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/playwright-server/connect:
 *   post:
 *     summary: Connect to Playwright server
 *     tags: [Playwright Server]
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               browserType:
 *                 type: string
 *                 enum: [chromium, firefox, webkit]
 *                 default: chromium
 *     responses:
 *       200:
 *         description: Successfully connected
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 */
router.post('/connect', async (req, res) => {
  try {
    const { browserType = 'chromium' } = req.body;
    await playwrightClient.connect(browserType);
    res.json({ success: true, message: 'Connected to Playwright server' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/playwright-server/session:
 *   post:
 *     summary: Create a new browser session (context + page)
 *     tags: [Playwright Server]
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               contextOptions:
 *                 type: object
 *                 description: Browser context options
 *     responses:
 *       200:
 *         description: Session created successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/PlaywrightSession'
 */
router.post('/session', async (req, res) => {
  try {
    const { contextOptions = {} } = req.body;
    
    // Create context
    const { context, contextId } = await playwrightClient.createContext(contextOptions);
    
    // Create page
    const { page, pageId } = await playwrightClient.createPage(contextId);
    
    res.json({
      contextId,
      pageId,
      browserType: 'chromium', // Default for now
      success: true
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/playwright-server/session/{pageId}/navigate:
 *   post:
 *     summary: Navigate to a URL
 *     tags: [Playwright Server]
 *     parameters:
 *       - in: path
 *         name: pageId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               url:
 *                 type: string
 *                 description: URL to navigate to
 *               options:
 *                 type: object
 *                 description: Navigation options
 *     responses:
 *       200:
 *         description: Navigation successful
 */
router.post('/session/:pageId/navigate', async (req, res) => {
  try {
    const { pageId } = req.params;
    const { url, options = {} } = req.body;
    
    if (!url) {
      return res.status(400).json({ error: 'URL is required' });
    }
    
    const response = await playwrightClient.navigateTo(pageId, url, options);
    res.json({ 
      success: true, 
      url: response.url(),
      status: response.status()
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/playwright-server/session/{pageId}/screenshot:
 *   post:
 *     summary: Take a screenshot
 *     tags: [Playwright Server]
 *     parameters:
 *       - in: path
 *         name: pageId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               options:
 *                 type: object
 *                 description: Screenshot options
 *     responses:
 *       200:
 *         description: Screenshot taken successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 screenshot:
 *                   type: string
 *                   description: Base64 encoded screenshot
 */
router.post('/session/:pageId/screenshot', async (req, res) => {
  try {
    const { pageId } = req.params;
    const { options = {} } = req.body;
    
    const screenshot = await playwrightClient.takeScreenshot(pageId, options);
    res.json({ 
      success: true,
      screenshot: screenshot.toString('base64')
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/playwright-server/session/{pageId}/click:
 *   post:
 *     summary: Click an element
 *     tags: [Playwright Server]
 *     parameters:
 *       - in: path
 *         name: pageId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               selector:
 *                 type: string
 *                 description: CSS selector
 *               options:
 *                 type: object
 *                 description: Click options
 *     responses:
 *       200:
 *         description: Click successful
 */
router.post('/session/:pageId/click', async (req, res) => {
  try {
    const { pageId } = req.params;
    const { selector, options = {} } = req.body;
    
    if (!selector) {
      return res.status(400).json({ error: 'Selector is required' });
    }
    
    await playwrightClient.clickElement(pageId, selector, options);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/playwright-server/session/{pageId}/type:
 *   post:
 *     summary: Type text into an element
 *     tags: [Playwright Server]
 *     parameters:
 *       - in: path
 *         name: pageId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               selector:
 *                 type: string
 *                 description: CSS selector
 *               text:
 *                 type: string
 *                 description: Text to type
 *               options:
 *                 type: object
 *                 description: Type options
 *     responses:
 *       200:
 *         description: Text typed successfully
 */
router.post('/session/:pageId/type', async (req, res) => {
  try {
    const { pageId } = req.params;
    const { selector, text, options = {} } = req.body;
    
    if (!selector || text === undefined) {
      return res.status(400).json({ error: 'Selector and text are required' });
    }
    
    await playwrightClient.typeText(pageId, selector, text, options);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/playwright-server/session/{pageId}/evaluate:
 *   post:
 *     summary: Execute JavaScript on the page
 *     tags: [Playwright Server]
 *     parameters:
 *       - in: path
 *         name: pageId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               script:
 *                 type: string
 *                 description: JavaScript code to execute
 *               args:
 *                 type: array
 *                 description: Arguments to pass to the script
 *     responses:
 *       200:
 *         description: Script executed successfully
 */
router.post('/session/:pageId/evaluate', async (req, res) => {
  try {
    const { pageId } = req.params;
    const { script, args = [] } = req.body;
    
    if (!script) {
      return res.status(400).json({ error: 'Script is required' });
    }
    
    const result = await playwrightClient.evaluateScript(pageId, script, args);
    res.json({ success: true, result });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/playwright-server/session/{pageId}/elements:
 *   post:
 *     summary: Find elements on the page
 *     tags: [Playwright Server]
 *     parameters:
 *       - in: path
 *         name: pageId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               selector:
 *                 type: string
 *                 description: CSS selector
 *     responses:
 *       200:
 *         description: Elements found successfully
 */
router.post('/session/:pageId/elements', async (req, res) => {
  try {
    const { pageId } = req.params;
    const { selector } = req.body;
    
    if (!selector) {
      return res.status(400).json({ error: 'Selector is required' });
    }
    
    const elements = await playwrightClient.findElements(pageId, selector);
    res.json({ success: true, elements: elements.length, selector });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/playwright-server/session/{pageId}/wait:
 *   post:
 *     summary: Wait for an element to be visible
 *     tags: [Playwright Server]
 *     parameters:
 *       - in: path
 *         name: pageId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               selector:
 *                 type: string
 *                 description: CSS selector
 *               options:
 *                 type: object
 *                 description: Wait options
 *     responses:
 *       200:
 *         description: Element found and visible
 */
router.post('/session/:pageId/wait', async (req, res) => {
  try {
    const { pageId } = req.params;
    const { selector, options = {} } = req.body;
    
    if (!selector) {
      return res.status(400).json({ error: 'Selector is required' });
    }
    
    await playwrightClient.waitForElement(pageId, selector, options);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/playwright-server/session/{pageId}:
 *   delete:
 *     summary: Close a page session
 *     tags: [Playwright Server]
 *     parameters:
 *       - in: path
 *         name: pageId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Page closed successfully
 */
router.delete('/session/:pageId', async (req, res) => {
  try {
    const { pageId } = req.params;
    await playwrightClient.closePage(pageId);
    res.json({ success: true, message: 'Page closed' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/playwright-server/context/{contextId}:
 *   delete:
 *     summary: Close a browser context
 *     tags: [Playwright Server]
 *     parameters:
 *       - in: path
 *         name: contextId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Context closed successfully
 */
router.delete('/context/:contextId', async (req, res) => {
  try {
    const { contextId } = req.params;
    await playwrightClient.closeContext(contextId);
    res.json({ success: true, message: 'Context closed' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/playwright-server/disconnect:
 *   post:
 *     summary: Disconnect from Playwright server
 *     tags: [Playwright Server]
 *     responses:
 *       200:
 *         description: Disconnected successfully
 */
router.post('/disconnect', async (req, res) => {
  try {
    await playwrightClient.disconnect();
    res.json({ success: true, message: 'Disconnected from Playwright server' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;