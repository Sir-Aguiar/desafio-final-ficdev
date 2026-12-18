import type { Metadata } from "next";
import { MapaAcumulado } from "../mapa-acumulado";

export const metadata: Metadata = { title: "Mapa acumulado" };

export default function MapaPage() {
  return <MapaAcumulado />;
}
