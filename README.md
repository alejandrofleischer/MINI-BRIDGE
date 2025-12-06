# Mini Bridge Master 🎴

A modern, web-based implementation of the card game **Mini Bridge**, built with React and enhanced with Google's Gemini AI.

## 🌟 Features

*   **Multiplayer Support:** Play with 3 to 6 players.
*   **Solo Mode:** Practice against intelligent bots.
*   **Progressive Rounds:** Hand sizes scale up (1 to 5) and back down.
*   **Smart Betting & Scoring:** Golden chip visualization for bets and dynamic "Progress Rail" scoring.
*   **AI Advisor:** Use the "Ask AI" button to get strategic advice powered by the Gemini API.
*   **Deep Linking:** Share room codes easily with a generated URL.

## 🚀 Getting Started

### Prerequisites

*   Node.js (v16 or higher)
*   npm or yarn

### Installation

1.  Clone the repository:
    ```bash
    git clone https://github.com/yourusername/mini-bridge.git
    ```
2.  Install dependencies:
    ```bash
    npm install
    ```
3.  Create a `.env` file in the root directory and add your Gemini API Key:
    ```env
    API_KEY=your_google_gemini_api_key
    ```
4.  Start the development server:
    ```bash
    npm start
    ```

## 🎮 How to Play

1.  **Betting Phase:** All players bet how many tricks they expect to win (0 to N).
2.  **Playing Phase:** Players play one card per turn. Highest card of the lead suit (or highest Trump) wins.
3.  **Scoring:**
    *   **+5 Points:** Exactly fulfilling your bet (e.g., Bet 2, Won 2).
    *   **+1 Point:** Per trick won up to your bet amount.
    *   **Penalties:** Points deducted for missing your bet or failing completely (Disaster Rule).

## 🛠️ Built With

*   React 18
*   TypeScript
*   Tailwind CSS
*   Lucide React (Icons)
*   Google GenAI SDK

## 📄 License

This project is open source.
