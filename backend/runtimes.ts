export type RuntimeProfile = {
  id: string;
  name: string;
  category: "backend" | "static" | "mobile" | "desktop";
  extensions: string[];
  build: string | null;
  start: string | null;
  note: string;
};

export const RUNTIMES: RuntimeProfile[] = [
  { id: "nodejs", name: "Node.js (JavaScript)", category: "backend", extensions: [".js", ".mjs", ".cjs"], build: null, start: "npm start", note: "Requer package.json com script start." },
  { id: "typescript", name: "Node.js + TypeScript", category: "backend", extensions: [".ts", ".tsx"], build: "npm run build", start: "npm start", note: "Compila TypeScript antes de iniciar; requer tsconfig.json." },
  { id: "python", name: "Python", category: "backend", extensions: [".py"], build: null, start: "python main.py", note: "Requer requirements.txt quando houver dependências." },
  { id: "java", name: "Java", category: "backend", extensions: [".java", ".jar"], build: "mvn package", start: "java -jar app.jar", note: "Perfil preparado para projetos Maven/JAR." },
  { id: "go", name: "Go", category: "backend", extensions: [".go"], build: "go build -o app .", start: "./app", note: "Requer go.mod." },
  { id: "rust", name: "Rust", category: "backend", extensions: [".rs"], build: "cargo build --release", start: "./target/release/app", note: "Requer Cargo.toml." },
  { id: "php", name: "PHP", category: "backend", extensions: [".php"], build: null, start: "php -S 0.0.0.0:8080 -t public", note: "Servidor PHP integrado para aplicações web." },
  { id: "ruby", name: "Ruby", category: "backend", extensions: [".rb"], build: null, start: "ruby app.rb", note: "Requer Gemfile quando houver gems." },
  { id: "static", name: "HTML, CSS e JavaScript", category: "static", extensions: [".html", ".css", ".js"], build: null, start: null, note: "Site estático; publicação requer armazenamento e servidor configurados." },
  { id: "android", name: "Android (APK/AAB)", category: "mobile", extensions: [".kt", ".java"], build: "./gradlew assembleRelease", start: null, note: "Build Android ainda depende de worker com Android SDK." },
  { id: "ios", name: "iOS (IPA)", category: "mobile", extensions: [".swift"], build: "xcodebuild", start: null, note: "Build exige macOS, Xcode e assinatura Apple." },
  { id: "desktop", name: "Desktop (Windows/macOS/Linux)", category: "desktop", extensions: [".ts", ".js", ".py", ".rs", ".go"], build: null, start: null, note: "Build por sistema operacional ainda depende de workers próprios." }
];
