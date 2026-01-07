import ScannerWrapper from "@/components/ScannerWrapper";

export default function Home() {
  return (
    <main className="min-h-screen bg-[var(--background)] flex flex-col items-center justify-center">
      <div className="w-full max-w-md px-4">
        <ScannerWrapper />
      </div>
    </main>
  );
}
