import Brand from './Brand';

export default function Footer() {
  return (
    <footer>
      <Brand variant="footer" to="/"/>
      <span>Your Events, All Together</span>
      <span>© {new Date().getFullYear()} Eventora</span>
    </footer>
  );
}
