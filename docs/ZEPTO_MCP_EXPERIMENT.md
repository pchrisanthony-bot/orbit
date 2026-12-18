# Zepto MCP Experiment — Technical Investigation & Boundaries

**Reference repository:** https://github.com/zeptonow/mcp  
**Remote MCP endpoint:** `https://mcp.zepto.co.in/mcp`  
**Status in ORBIT:** **Developer-only local experiment — NOT connected to ORBIT's multi-user backend**

---

## 1. What Zepto MCP Is

Zepto's official Model Context Protocol (MCP) integration (`zeptonow/mcp`) exposes conversational tools for an AI client (such as Claude or ChatGPT Developer Mode) over a remote MCP server (`https://mcp.zepto.co.in/mcp`).

Observed capabilities in Zepto's public documentation:

1. **Product Search:** Natural-language catalog queries scoped to the authenticated user's session/location.
2. **Cart Management:** Adding, updating, and removing items in the user's personal Zepto cart.
3. **Order & Payment Flows:** Inspecting past orders and initiating real transactions/payment methods inside the AI client.
4. **Authentication:** Interactive OAuth flow using the individual user's Indian mobile number and OTP.

---

## 2. Why It Must NOT Be Used as ORBIT's Multi-User Backend

1. **Personal-Account OAuth Scope:** Authentication binds to an individual consumer's Zepto mobile number and OTP session—not a server-to-server B2B/affiliate client credential.
2. **No Multi-User Commercial Authorization:** Using a developer's personal Zepto OAuth session to serve prices or catalog data to multiple ORBIT users would violate session boundaries and is not an authorized commercial API integration.
3. **Purchase & Payment Risk:** Because the MCP exposes real cart and order/payment capabilities, wiring it into ORBIT's shared backend introduces unacceptable accidental-order and payment risks.
4. **Rate-Limit & Location Coupling:** Quick-commerce pricing and stock depend on the user's delivery pincode/dark-store inventory tied to their personal session.

---

## 3. Safe Developer-Side Experiment Protocol

If a developer wants to inspect Zepto MCP locally with **their own personal Zepto account**:

1. Connect **only** from a personal local MCP client (e.g., local Claude/ChatGPT Developer Mode or an isolated local script) to `https://mcp.zepto.co.in/mcp`.
2. Authenticate using **only the developer's own phone number + OTP**; never store or commit tokens in `.env`, SQLite, or git.
3. **Disable / never invoke purchase, checkout, or payment tools.** Restrict any experiment strictly to read-only product/price lookup for personal testing.
4. Do **not** persist, expose, or redistribute raw MCP responses into ORBIT's multi-user database or public API routes.
5. In ORBIT itself, quick-commerce prices come exclusively from:
   - Private client-side Tesseract.js screenshot OCR + user verification (`/quick-commerce`),
   - Private manual user price observations (`/quick-commerce`),
   - Open Food Facts (ODbL) & Open Prices (community historical observations), and
   - External comparison link to Smartprix Grocery (`https://www.smartprix.com/grocery`).
