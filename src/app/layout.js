import './globals.css'  // <--- ¡ESTA LÍNEA ES LA CLAVE!

export const metadata = {
  title: 'Recetario Alfredo Solares',
  description: 'Sistema de Gestión de Salud',
}

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  )
}