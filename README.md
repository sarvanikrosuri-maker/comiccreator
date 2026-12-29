An AI-powered web application that transforms simple story ideas into visually engaging comics. Users can create stories, generate comic scenes, add dialogues, and bring their imagination to life using Artificial Intelligence.

Creating comics traditionally requires storytelling skills, illustration, character development, dialogue writing, and page designing.

AI Comic Creator simplifies this process by integrating Artificial Intelligence into a user-friendly web application. Users simply provide a story idea, and the application helps transform it into a structured comic.

Features

- **AI-Powered Story Generation:** Transform simple ideas into creative stories.
- **Comic Generation:** Convert generated stories into comic scenes and panels.
- **Character Creation:** Generate characters for comic stories.
- **Dialogue Generation:** Create dialogues for different characters.
- **Visual Illustrations:** Generate illustrations to represent comic scenes.
- **Comic Editing:** View and customise generated comic content.
- **AI Integration:** Uses multiple AI providers to support content generation.
- **Responsive Interface:** User-friendly web interface.
- **Application Monitoring:** Monitor backend performance using Prometheus and Grafana.

Technologies Used

### Frontend
- React.js
- TypeScript
- Vite
- HTML
- CSS

### Backend
- Node.js
- Express.js
- TypeScript

### Artificial Intelligence
- Google Gemini API
- Groq API

### Monitoring
- Prometheus
- Grafana

### Development and Deployment
- Git and GitHub
- Vercel
- Render

System Architecture

The application follows a frontend-backend architecture.

1. The user enters a story idea through the frontend.
2. The frontend sends the request to the backend.
3. The backend communicates with the integrated AI services.
4. AI processes the input and generates comic content.
5. The backend sends the generated content to the frontend.
6. The frontend displays the generated comic to the user.

Prometheus collects backend performance metrics, and Grafana visualises these metrics through monitoring dashboards.

 Live Application

**Frontend:** https://comiccreator-psi.vercel.app

**Backend:** https://comiccreator-ff8j.onrender.com

Installation and Setup

### Prerequisites

Make sure the following software is installed:

- Node.js
- npm
- Git
- Visual Studio Code

### Step 1: Clone the Repository

```bash
git clone https://github.com/sarvanikrosuri-maker/comiccreator.git
```

### Step 2: Navigate to the Project Folder

```bash
cd comiccreator
```

### Step 3: Install Dependencies

```bash
npm install
```

### Step 4: Configure Environment Variables

Create the required environment configuration files and add the necessary API keys and application settings.

Never upload private API keys or secrets to GitHub.

### Step 5: Run the Application

```bash
npm run dev
```

Open the local URL displayed in your terminal.

Application Monitoring

The project integrates Prometheus and Grafana for backend monitoring.

The monitoring dashboard provides information about:

- Backend availability
- Total HTTP requests
- HTTP request rate
- Total AI requests
- AI request rate
- Average AI response time
- CPU usage
- Memory consumption
- AI token usage

Prometheus collects the metrics, while Grafana presents them through visual dashboards.

 Project Objectives

- Make comic creation easier and faster.
- Reduce the manual effort involved in storytelling and illustration.
- Provide an accessible platform for creative storytelling.
- Explore practical applications of Artificial Intelligence.
- Combine modern web development with AI-powered content generation.


Future Enhancements

- Additional comic illustration styles.
- Advanced character customisation.
- More comic editing options.
- Improved AI-generated illustrations.
- Enhanced comic export options.
- Personalised comic creation experience.

 Team Members
1 Krosuri Hrithvika Sarvani
2 Lanke Devi Mallika
3	Jogi Yasaswini Sri Lakshmi Prasanna
4 Kolavennu Rushitha Sree

 License

This project was developed for academic and educational purposes.
