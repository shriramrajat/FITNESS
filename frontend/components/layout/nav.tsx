"use client"
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Dumbbell, Utensils, TrendingUp, Moon, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  { name: "Today", href: "/today", icon: CalendarDays },
  { name: "Workout", href: "/workout", icon: Dumbbell },
  { name: "Nutrition", href: "/nutrition", icon: Utensils },
  { name: "Progress", href: "/progress", icon: TrendingUp },
  { name: "Recovery", href: "/recovery", icon: Moon },
  { name: "Settings", href: "/settings", icon: Settings },
];

export function MainNav() {
  const pathname = usePathname();

  return (
    <>
      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-neutral-950 border-t border-neutral-900 flex items-center justify-around z-50 px-2 pb-safe">
        {navItems.map((item) => {
          const isActive = pathname.startsWith(item.href);
          return (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center w-full h-full space-y-1 transition-colors",
                isActive ? "text-blue-500" : "text-neutral-500 hover:text-neutral-300"
              )}
            >
              <item.icon className="h-5 w-5" />
              <span className="text-[10px] font-medium">{item.name}</span>
            </Link>
          );
        })}
      </nav>

      {/* Desktop Sidebar Nav */}
      <nav className="hidden md:flex flex-col w-64 h-screen bg-neutral-950 border-r border-neutral-900 sticky top-0 py-8">
        <div className="px-6 mb-8">
          <h1 className="text-xl font-bold tracking-tighter">FITNESS OS</h1>
        </div>
        <div className="flex-1 px-4 space-y-2">
          {navItems.map((item) => {
            const isActive = pathname.startsWith(item.href);
            return (
              <Link
                key={item.name}
                href={item.href}
                className={cn(
                  "flex items-center space-x-3 px-3 py-2.5 rounded-md transition-colors font-medium text-sm",
                  isActive 
                    ? "bg-blue-600/10 text-blue-500" 
                    : "text-neutral-400 hover:bg-neutral-900 hover:text-white"
                )}
              >
                <item.icon className="h-5 w-5" />
                <span>{item.name}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
