import { LaunchNow } from "@/components/Launch";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <LaunchNow />
      <div className="relative mx-auto min-h-dvh w-full max-w-[430px]">{children}</div>
    </>
  );
}
