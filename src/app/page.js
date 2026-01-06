'use client';
import { useState, useEffect, useRef } from 'react';
import { jsPDF } from "jspdf";
import Script from 'next/script';
import { PlusCircle, Search, FileText, User, Activity, Clock, MapPin, Stethoscope, Pill, CreditCard, Phone, Download, Lock } from 'lucide-react';

export default function SistemaSalud() {
  // --- ESTADOS ---
  const [vista, setVista] = useState('lista'); 
  const [pacientes, setPacientes] = useState([]);
  const [pacienteActual, setPacienteActual] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(false);

  // --- DATOS CONSULTA ---
  const [consulta, setConsulta] = useState({
    medico: '', 
    sintomas: '',
    diagnostico: '',
    receta: '',
    progreso: 'Inicio de tratamiento'
  });

  const inputRef = useRef(null);

  // --- PERSISTENCIA ---
  useEffect(() => {
    const datos = localStorage.getItem('solares_pacientes_v6'); 
    if (datos) setPacientes(JSON.parse(datos));
  }, []);

  useEffect(() => {
    if (pacientes.length > 0) {
      localStorage.setItem('solares_pacientes_v6', JSON.stringify(pacientes));
    }
  }, [pacientes]);

  // --- GOOGLE MAPS ---
  useEffect(() => {
    if (vista === 'ficha' && window.google && inputRef.current) {
      const autocomplete = new window.google.maps.places.Autocomplete(inputRef.current, {
        types: ['geocode'],
        componentRestrictions: { country: "bo" }
      });
      autocomplete.addListener("place_changed", () => {
        const place = autocomplete.getPlace();
        if(place.formatted_address){
           setPacienteActual(prev => ({ ...prev, ubicacion: place.formatted_address }));
        }
      });
    }
  }, [vista]);

  // --- FUNCIÓN: DESCARGAR EXCEL ORDENADO (CSV con ;) ---
  const descargarReporte = () => {
    const pass = prompt("🔐 SEGURIDAD REQUERIDA\nIngrese la contraseña para descargar el Excel:");
    
    // CONTRASEÑA
    if (pass !== "solares2026M100") {
        return alert("❌ Contraseña incorrecta.");
    }

    if (pacientes.length === 0) return alert("No hay datos para exportar.");

    // 1. CABECERAS (Separadas por punto y coma para que Excel las reconozca como columnas)
    let csvContent = "NOMBRE COMPLETO;C.I.;CELULAR;UBICACION;TOTAL VISITAS;ULTIMA FECHA;ULTIMO DIAGNOSTICO\n";

    // 2. FILAS DE DATOS
    pacientes.forEach(p => {
        const ultimaVisita = p.historial.length > 0 ? p.historial[0] : null;
        const fechaUltima = ultimaVisita ? ultimaVisita.fecha : "Sin visitas";
        const dxUltimo = ultimaVisita ? ultimaVisita.diagnostico : "-";
        
        // Limpiamos los textos para evitar errores (quitamos ; y saltos de línea)
        const limpiar = (texto) => texto ? texto.replace(/;/g, " ").replace(/\n/g, " ") : "";

        const nombre = limpiar(p.nombre).toUpperCase();
        const ci = limpiar(p.ci) || "S/N";
        const cel = limpiar(p.celular);
        const ubi = limpiar(p.ubicacion);
        const dx = limpiar(dxUltimo);
        
        const fila = `${nombre};${ci};${cel};${ubi};${p.historial.length};${fechaUltima};${dx}`;
        csvContent += fila + "\n";
    });

    // 3. GENERAR ARCHIVO (Con BOM \uFEFF para que reconozca tildes y Ñ)
    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    
    const fechaHoy = new Date().toLocaleDateString().replace(/\//g, '-');
    link.setAttribute("href", url);
    // Le ponemos extensión .csv, Excel lo abrirá automáticamente
    link.setAttribute("download", `BaseDatos_Solares_${fechaHoy}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };


  // --- PDF CONSOLIDADO (SOLO NOMBRE) ---
  const getImageData = (url) => {
    return new Promise((resolve) => {
      const img = new Image();
      img.src = url; 
      img.onload = () => {
        const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
        const ctx = c.getContext("2d"); ctx.drawImage(img, 0, 0);
        resolve({ success: true, base64: c.toDataURL("image/png"), w: img.width, h: img.height });
      }; img.onerror = () => resolve({ success: false });
    });
  };

  const generarPDF = async (datosVisita) => {
    setCargando(true);
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: [140, 216] });
    const PageWidth = 140; const PageHeight = 216; const HEADER_LIMIT = 45;

    const imgFondoHeader = await getImageData('/fondo_dos.png');
    const imgInferior = await getImageData('/fondo_inferior.png');
    const logoSolares = await getImageData('/logo_alfredo.png');

    // 1. Cabecera
    if (imgFondoHeader.success) doc.addImage(imgFondoHeader.base64, 'PNG', 0, 0, PageWidth, HEADER_LIMIT);
    doc.saveGraphicsState(); doc.setGState(new doc.GState({ opacity: 0.6 })); 
    doc.setFillColor(255, 255, 255); doc.rect(0, 0, PageWidth, HEADER_LIMIT, 'F'); doc.restoreGraphicsState();
    if (logoSolares.success) {
        const lw = 80; const lh = (logoSolares.h * lw) / logoSolares.w;
        doc.addImage(logoSolares.base64, 'PNG', (PageWidth - lw)/2, 6, lw, lh);
    }
    doc.setDrawColor(234, 88, 12); doc.setLineWidth(1); doc.line(0, HEADER_LIMIT, PageWidth, HEADER_LIMIT);

    // 2. Pie
    let footerY = PageHeight;
    if (imgInferior.success) {
        const fh = (imgInferior.h * PageWidth) / imgInferior.w; footerY = PageHeight - fh;
        doc.addImage(imgInferior.base64, 'PNG', 0, footerY, PageWidth, fh);
        doc.setFontSize(7); doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold");
        doc.text("Gestión con Futuro - 2026-2031", PageWidth - 5, footerY + (fh/2) + 2, null, null, "right");
    }

    // 3. Datos
    const startY_Datos = HEADER_LIMIT + 10; 
    const labelX = 10; const valueX = 38; const lineEndX = PageWidth - 10;
    let currentY = startY_Datos;

    doc.setFontSize(9);
    doc.setDrawColor(200); doc.setLineWidth(0.1); doc.setLineDashPattern([1, 1.5], 0);

    doc.setTextColor(80); doc.setFont("helvetica", "bold"); doc.text("MÉDICO:", labelX, currentY);
    doc.setTextColor(0); doc.setFont("helvetica", "normal"); 
    doc.text(datosVisita.medico.toUpperCase() || "........................................", valueX, currentY);
    doc.line(valueX, currentY + 1.5, lineEndX, currentY + 1.5);

    currentY += 9;
    doc.setTextColor(80); doc.setFont("helvetica", "bold"); doc.text("PACIENTE:", labelX, currentY);
    doc.setTextColor(0); doc.setFont("helvetica", "normal"); 
    doc.text(pacienteActual.nombre.toUpperCase() || "........................................", valueX, currentY);
    doc.line(valueX, currentY + 1.5, lineEndX, currentY + 1.5);

    currentY += 9;
    doc.setTextColor(80); doc.setFont("helvetica", "bold"); doc.text("UBICACIÓN:", labelX, currentY);
    doc.setTextColor(0); doc.setFont("helvetica", "normal"); 
    const dir = pacienteActual.ubicacion.length > 50 ? pacienteActual.ubicacion.substring(0,50)+"..." : pacienteActual.ubicacion;
    doc.text(dir || "........................................", valueX, currentY);
    doc.line(valueX, currentY + 1.5, lineEndX, currentY + 1.5);
    doc.setLineDashPattern([], 0);

    // 4. Caja Receta
    const boxY = currentY + 8; const boxH = 100;
    doc.setDrawColor(180); doc.setLineWidth(0.1); doc.setFillColor(255, 255, 255); 
    doc.roundedRect(8, boxY, PageWidth - 16, boxH, 3, 3, 'FD');

    if (logoSolares.success) {
        doc.saveGraphicsState(); doc.setGState(new doc.GState({ opacity: 0.06 }));
        const ww = 75; const wh = (logoSolares.h * ww) / logoSolares.w;
        doc.addImage(logoSolares.base64, 'PNG', 8 + (PageWidth-16)/2 - ww/2, boxY + boxH/2 - wh/2, ww, wh);
        doc.restoreGraphicsState();
    }

    doc.setFontSize(24); doc.setFont("times", "bold"); doc.setTextColor(234, 88, 12); doc.text("Rp./", 16, boxY + 13);
    doc.setFontSize(11); doc.setTextColor(0); doc.setFont("helvetica", "normal");
    const textoReceta = datosVisita.receta || "";
    doc.text(doc.splitTextToSize(textoReceta, PageWidth - 32), 16, boxY + 26);
    
    const fecha = new Date().toLocaleDateString('es-BO', { day: 'numeric', month: 'long', year: 'numeric' });
    doc.setFontSize(8); doc.setTextColor(150); doc.text(`Santa Cruz, ${fecha}`, PageWidth - 14, boxY + boxH - 5, null, null, "right");

    doc.save(`Receta_${pacienteActual.nombre}.pdf`);
    setCargando(false);
  };

  // --- LÓGICA DE NEGOCIO ---
  const crearPaciente = () => {
    const nuevo = { id: Date.now(), nombre: '', ci: '', celular: '', ubicacion: '', historial: [] };
    setPacienteActual(nuevo);
    setVista('ficha');
    setConsulta({ medico: '', sintomas: '', diagnostico: '', receta: '', progreso: 'Primera consulta' });
  };

  const seleccionarPaciente = (paciente) => {
    setPacienteActual(paciente);
    setVista('ficha');
    setConsulta({ medico: '', sintomas: '', diagnostico: '', receta: '', progreso: 'Seguimiento' });
  };

  const guardarConsulta = () => {
    if (!pacienteActual.nombre) return alert("Falta nombre del paciente");
    
    if (!pacienteActual.celular || pacienteActual.celular.trim().length < 8) {
        return alert("⚠️ EL CELULAR ES OBLIGATORIO.\nDebe tener al menos 8 dígitos.");
    }

    if (!consulta.medico) return alert("Firma del Médico obligatoria");

    const nuevaVisita = {
      fecha: new Date().toLocaleDateString(),
      ...consulta
    };

    const pacienteActualizado = {
      ...pacienteActual,
      historial: [nuevaVisita, ...pacienteActual.historial]
    };

    const otros = pacientes.filter(p => p.id !== pacienteActual.id);
    setPacientes([pacienteActualizado, ...otros]);
    setPacienteActual(pacienteActualizado);
    
    if(confirm("Guardado correctamente. ¿Generar PDF?")) generarPDF(nuevaVisita);
    setConsulta({ medico: consulta.medico, sintomas: '', diagnostico: '', receta: '', progreso: 'En tratamiento' });
  };

  // --- VISTA 1: LISTA ---
  if (vista === 'lista') {
    const filtrados = pacientes.filter(p => {
        const termino = busqueda.toLowerCase();
        const coincideNombre = p.nombre.toLowerCase().includes(termino);
        const coincideCI = p.ci && p.ci.toLowerCase().includes(termino);
        const coincideCelular = p.celular && p.celular.includes(termino);
        return coincideNombre || coincideCI || coincideCelular;
    });

    return (
      <div className="min-h-screen bg-gray-50 p-6 font-sans">
        <div className="max-w-4xl mx-auto">
            <div className="flex justify-between items-center mb-8">
                <div><h1 className="text-3xl font-extrabold text-gray-800">Panel Médico</h1><p className="text-orange-600 font-medium">Gestión Alfredo Solares</p></div>
                
                <div className="flex gap-3">
                    {/* BOTÓN REPORTE EXCEL (Corregido) */}
                    <button onClick={descargarReporte} className="bg-green-600 text-white px-4 py-3 rounded-xl font-bold flex items-center gap-2 shadow-lg hover:bg-green-700 transition">
                        <Download size={20} /> Excel <Lock size={14} className="opacity-70"/>
                    </button>
                    
                    <button onClick={crearPaciente} className="bg-gray-800 text-white px-6 py-3 rounded-xl font-bold flex items-center gap-2 shadow-lg hover:bg-black transition">
                        <PlusCircle size={20} /> Nuevo Paciente
                    </button>
                </div>
            </div>
            
            <div className="bg-white p-4 rounded-xl shadow border border-gray-200 mb-6 flex items-center gap-3">
                <Search className="text-gray-400" />
                <input 
                    type="text" 
                    placeholder="Buscar por Nombre, C.I. o Celular..." 
                    className="w-full outline-none" 
                    value={busqueda} 
                    onChange={e => setBusqueda(e.target.value)} 
                />
            </div>

            <div className="grid gap-3">
                {filtrados.length === 0 ? <p className="text-center text-gray-400 py-10">No se encontraron pacientes.</p> : 
                    filtrados.map(p => (
                        <div key={p.id} onClick={() => seleccionarPaciente(p)} className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-orange-500 cursor-pointer hover:shadow-md flex justify-between">
                            <div>
                                <h3 className="font-bold text-gray-800">{p.nombre}</h3>
                                <div className="flex gap-3 text-sm text-gray-500 mt-1">
                                    {p.ci && <span className="flex items-center gap-1 bg-gray-100 px-2 rounded"><CreditCard size={12}/> {p.ci}</span>}
                                    <span className="flex items-center gap-1"><Phone size={12}/> {p.celular}</span>
                                </div>
                            </div>
                            <div className="text-right">
                                <span className="text-xs bg-orange-100 text-orange-700 px-2 py-1 rounded font-bold">{p.historial.length} Visitas</span>
                            </div>
                        </div>
                    ))
                }
            </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 p-4 font-sans">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-6">
            
            {/* LATERAL */}
            <div className="md:col-span-4 space-y-4">
                <button onClick={() => setVista('lista')} className="text-gray-600 font-bold mb-2 flex items-center gap-2">&larr; Volver</button>
                
                <div className="bg-white p-6 rounded-2xl shadow border-t-8 border-orange-500">
                    <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2"><User size={20}/> Datos Paciente</h2>
                    <div className="space-y-3">
                        <div>
                            <label className="text-xs font-bold text-gray-400">NOMBRE COMPLETO</label>
                            <input type="text" className="w-full bg-gray-50 p-2 rounded border font-bold" value={pacienteActual.nombre} onChange={e => setPacienteActual({...pacienteActual, nombre: e.target.value})} />
                        </div>
                        
                        <div>
                            <label className="text-xs font-bold text-gray-400">C.I. (Opcional)</label>
                            <input type="text" className="w-full bg-gray-50 p-2 rounded border" placeholder="Cualquier formato" value={pacienteActual.ci} onChange={e => setPacienteActual({...pacienteActual, ci: e.target.value})} />
                        </div>

                        <div>
                            <label className="text-xs font-bold text-orange-600 flex justify-between">
                                CELULAR (Mín 8 dígitos) <span>*Obligatorio</span>
                            </label>
                            <input 
                                type="text" 
                                className={`w-full bg-gray-50 p-2 rounded border ${!pacienteActual.celular || pacienteActual.celular.length < 8 ? 'border-orange-300 bg-orange-50' : ''}`}
                                placeholder="Requerido"
                                value={pacienteActual.celular} 
                                onChange={e => setPacienteActual({...pacienteActual, celular: e.target.value})} 
                            />
                        </div>

                        <div>
                            <label className="text-xs font-bold text-gray-400">UBICACIÓN</label>
                            <input ref={inputRef} type="text" className="w-full bg-gray-50 p-2 rounded border" value={pacienteActual.ubicacion} onChange={e => setPacienteActual({...pacienteActual, ubicacion: e.target.value})} />
                        </div>
                    </div>
                </div>

                {/* HISTORIAL CON RECETA */}
                <div className="bg-white p-6 rounded-2xl shadow h-full max-h-[500px] flex flex-col">
                    <h3 className="text-sm font-bold text-gray-400 mb-3 flex items-center gap-2 shrink-0"><Clock size={16}/> HISTORIAL CLÍNICO</h3>
                    <div className="space-y-4 overflow-y-auto pr-1 grow">
                        {pacienteActual.historial.length === 0 && <p className="text-xs text-gray-300">Sin historial</p>}
                        {pacienteActual.historial.map((h, i) => (
                            <div key={i} className="border-b border-gray-100 pb-3 last:border-0 hover:bg-gray-50 p-3 rounded transition bg-gray-50/50">
                                <div className="flex justify-between items-start mb-1">
                                    <p className="text-xs font-bold text-gray-800">{h.fecha}</p>
                                    <span className="text-[10px] text-gray-500 bg-white border border-gray-200 px-2 py-0.5 rounded-full">Dr. {h.medico}</span>
                                </div>
                                <p className="text-xs font-semibold text-blue-600 mb-2">Dx: {h.diagnostico}</p>
                                
                                {h.receta && (
                                    <div className="p-2 bg-yellow-50 rounded border border-yellow-200 flex gap-2 items-start shadow-sm">
                                        <Pill size={14} className="text-yellow-600 mt-0.5 shrink-0"/>
                                        <div className="w-full">
                                            <p className="text-[10px] font-bold text-yellow-700 uppercase mb-0.5">Recetado:</p>
                                            <p className="text-[10px] text-gray-700 italic leading-tight whitespace-pre-wrap">{h.receta}</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* FORMULARIO CONSULTA */}
            <div className="md:col-span-8">
                <div className="bg-white p-8 rounded-3xl shadow-xl">
                    <div className="flex justify-between items-center mb-6">
                        <h2 className="text-2xl font-extrabold text-gray-800 flex items-center gap-2"><Activity className="text-green-500" /> Consulta Actual</h2>
                        <span className="text-sm bg-gray-100 px-3 py-1 rounded-full text-gray-500">{new Date().toLocaleDateString()}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-4 mb-4">
                        <div className="col-span-2 bg-blue-50 p-4 rounded-xl border border-blue-100">
                            <label className="text-sm font-bold text-blue-800 flex items-center gap-2"><Stethoscope size={16}/> Médico de Turno</label>
                            <input type="text" className="w-full bg-white border border-blue-200 p-3 rounded-lg mt-1 font-bold outline-none" placeholder="Su nombre..." value={consulta.medico} onChange={e => setConsulta({...consulta, medico: e.target.value})} />
                        </div>

                        <div className="col-span-2">
                            <label className="text-sm font-bold text-gray-600">Síntomas</label>
                            <textarea className="w-full bg-gray-50 border border-gray-200 p-3 rounded-xl h-20 outline-none" placeholder="Descripción..." value={consulta.sintomas} onChange={e => setConsulta({...consulta, sintomas: e.target.value})}></textarea>
                        </div>
                        
                        <div>
                            <label className="text-sm font-bold text-gray-600">Diagnóstico</label>
                            <input type="text" className="w-full bg-gray-50 border border-gray-200 p-3 rounded-xl outline-none" value={consulta.diagnostico} onChange={e => setConsulta({...consulta, diagnostico: e.target.value})} />
                        </div>

                        <div>
                            <label className="text-sm font-bold text-gray-600">Progreso</label>
                            <select className="w-full bg-gray-50 border border-gray-200 p-3 rounded-xl outline-none" value={consulta.progreso} onChange={e => setConsulta({...consulta, progreso: e.target.value})}>
                                <option>Inicio de tratamiento</option>
                                <option>En observación</option>
                                <option>Mejorando</option>
                                <option>Alta médica</option>
                            </select>
                        </div>

                        <div className="col-span-2">
                            <label className="text-sm font-bold text-orange-600">Receta Médica (Para PDF)</label>
                            <textarea className="w-full bg-yellow-50 border border-yellow-200 p-4 rounded-xl h-32 outline-none font-medium text-gray-700" placeholder="Rp./..." value={consulta.receta} onChange={e => setConsulta({...consulta, receta: e.target.value})}></textarea>
                        </div>
                    </div>

                    <button onClick={guardarConsulta} disabled={cargando} className="w-full bg-gray-900 text-white py-4 rounded-xl font-bold text-lg hover:bg-black shadow-lg flex justify-center items-center gap-2">
                        <FileText size={20} /> Guardar y Generar PDF
                    </button>
                </div>
            </div>
        </div>
        <Script src={`https://maps.googleapis.com/maps/api/js?key=AIzaSyAJC-OQBRnwcv5bKxDvxMjgkdTi08vGeHY&libraries=places`} strategy="lazyOnload"/>
    </div>
  );
}