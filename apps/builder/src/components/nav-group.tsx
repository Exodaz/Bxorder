"use client"

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@chatbotx.io/ui/components/ui/collapsible"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@chatbotx.io/ui/components/ui/dropdown-menu"
import {
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@chatbotx.io/ui/components/ui/sidebar"
import { ChevronRightIcon, type LucideIcon } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"

/**
 * A sidebar entry that opens into its pages: in place on the wide rail, as a
 * flyout on the icon-only one. It opens itself when one of its pages is shown.
 */
export function NavGroup({
  item,
}: {
  item: {
    title: string
    icon?: LucideIcon
    items: { title: string; url: string }[]
  }
}) {
  const pathname = usePathname()
  const { isMobile, state, setOpenMobile } = useSidebar()
  const isShown = (url: string) =>
    pathname === url || pathname.startsWith(`${url}/`)
  const isActive = item.items.some((child) => isShown(child.url))
  const [open, setOpen] = useState(isActive)

  useEffect(() => {
    if (isActive) {
      setOpen(true)
    }
  }, [isActive])

  const icon = item.icon ? <item.icon className="size-5 shrink-0" /> : null

  if (state === "collapsed" && !isMobile) {
    return (
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton className="h-9" isActive={isActive}>
                {icon}
                <span className="sr-only">{item.title}</span>
              </SidebarMenuButton>
            }
          />
          <DropdownMenuContent align="start" className="min-w-48" side="right">
            {item.items.map((child) => (
              <DropdownMenuItem
                key={child.url}
                render={<Link href={child.url}>{child.title}</Link>}
              />
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    )
  }

  return (
    <Collapsible
      onOpenChange={setOpen}
      open={open}
      render={<SidebarMenuItem />}
    >
      <CollapsibleTrigger
        render={
          <SidebarMenuButton className="h-9 cursor-pointer" isActive={isActive}>
            {icon}
            <span className="truncate">{item.title}</span>
            <ChevronRightIcon
              className={`ms-auto size-4 transition-transform ${open ? "rotate-90" : ""}`}
            />
          </SidebarMenuButton>
        }
      />
      <CollapsibleContent>
        <SidebarMenuSub>
          {item.items.map((child) => (
            <SidebarMenuSubItem key={child.url}>
              <SidebarMenuSubButton
                isActive={isShown(child.url)}
                render={
                  <Link
                    aria-current={isShown(child.url) ? "page" : undefined}
                    href={child.url}
                    onClick={() => setOpenMobile(false)}
                  />
                }
              >
                <span>{child.title}</span>
              </SidebarMenuSubButton>
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      </CollapsibleContent>
    </Collapsible>
  )
}
