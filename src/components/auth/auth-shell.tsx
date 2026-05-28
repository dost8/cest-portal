interface AuthShellProps {
  children: React.ReactNode;
}

export function AuthShell({ children }: AuthShellProps) {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-hidden lg:flex-row">
      <div className="relative hidden overflow-hidden p-8 lg:flex lg:w-1/2 lg:flex-col lg:justify-between xl:w-[55%] xl:p-12">
        <img
          src="/bg_cover.jpg"
          alt="DOST VIII Building"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-primary/75 dark:bg-primary/60" />
        <div className="relative z-10 flex items-center gap-3 xl:gap-4">
          <img
            src="/cest_logo.png"
            alt="CEST Logo"
            className="h-14 w-14 flex-shrink-0 rounded-lg xl:h-20 xl:w-20"
          />
          <img
            src="/logo_cover.png"
            alt="DOST VIII Logo"
            className="h-14 w-14 flex-shrink-0 rounded-lg xl:h-20 xl:w-20"
          />
          <div className="min-w-0">
            <p className="truncate text-xs font-bold leading-snug text-white xl:text-sm">
              Department of Science and Technology
            </p>
            <p className="mt-1 text-[11px] text-white/70 xl:text-xs">
              Region VIII - Eastern Visayas
            </p>
          </div>
        </div>
        <div className="relative z-10">
          <div className="mb-2 h-1 w-12 rounded-full bg-white/60" />
          <h1 className="mb-1 text-2xl font-bold leading-tight text-white xl:text-4xl">
            CEST Monitoring Portal
          </h1>
          <p className="max-w-xs text-xs leading-relaxed text-white/80 xl:text-sm">
            Project monitoring, reporting, and coordination in one portal.
          </p>
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col items-center justify-center overflow-y-auto bg-background px-4 py-8 sm:px-6 sm:py-10 md:px-8 md:py-12">
        <div className="w-full max-w-sm md:max-w-md lg:max-w-sm xl:max-w-[400px]">
          <div className="mb-6 flex items-center justify-center gap-2.5 lg:hidden sm:mb-8 sm:gap-3">
            <img
              src="/cest_logo.png"
              alt="CEST Logo"
              className="h-9 w-9 rounded-lg sm:h-10 sm:w-10"
            />
            <img
              src="/logo_cover.png"
              alt="DOST VIII Logo"
              className="h-9 w-9 rounded-lg sm:h-10 sm:w-10"
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-foreground sm:text-sm">
                CEST Monitoring Portal
              </p>
              <p className="text-[11px] text-muted-foreground sm:text-xs">
                DOST Region VIII
              </p>
            </div>
          </div>

          {children}
        </div>
      </div>
    </div>
  );
}
