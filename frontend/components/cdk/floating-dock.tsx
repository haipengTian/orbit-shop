'use client';
/**
 * Note: Use position fixed according to your needs
 * Desktop navbar is better positioned at the bottom
 * Mobile navbar is better positioned at bottom right.
 **/

import Link from 'next/link';
import {cn} from '@/lib/utils';
import {IconLayoutNavbarCollapse} from '@tabler/icons-react';
import {
  AnimatePresence,
  MotionValue,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from 'motion/react';

import {useRef, useState, memo, useCallback} from 'react';

export interface FloatingDockItem {
  title: string;
  icon: React.ReactNode;
  href?: string;
  onClick?: () => void;
  tooltip?: string;
  customComponent?: React.ReactNode;
  external?: boolean;
  active?: boolean;
}

export const FloatingDock = ({
  items,
  desktopClassName,
  mobileClassName,
  mobileButtonClassName,
}: {
  items: FloatingDockItem[];
  desktopClassName?: string;
  mobileClassName?: string;
  mobileButtonClassName?: string;
}) => {
  return (
    <>
      <FloatingDockDesktop items={items} className={desktopClassName} />
      <FloatingDockMobile
        items={items}
        className={mobileClassName}
        buttonClassName={mobileButtonClassName}
      />
    </>
  );
};

const FloatingDockMobile = memo(
    ({
      items,
      className,
      buttonClassName,
    }: {
    items: FloatingDockItem[];
    className?: string;
    buttonClassName?: string;
  }) => {
      const [open, setOpen] = useState(false);

      const toggleOpen = useCallback(() => {
        setOpen((prev) => !prev);
      }, []);

      return (
        <div className={cn('relative block md:hidden', className)}>
          <AnimatePresence>
            {open && (
              <motion.div
                layoutId="nav"
                className="absolute inset-x-0 bottom-full mb-2 flex flex-col gap-1"
              >
                {items.map((item, idx) => {
                  if (item.title === 'divider') {
                    return null; // Mobile版本不显示分隔符
                  }
                  return (
                    <motion.div
                      key={item.title}
                      initial={{opacity: 0, y: 10}}
                      animate={{
                        opacity: 1,
                        y: 0,
                      }}
                      exit={{
                        opacity: 0,
                        y: 10,
                        transition: {
                          delay: idx * 0.05,
                        },
                      }}
                      transition={{delay: (items.length - 1 - idx) * 0.05}}
                    >
                      {item.customComponent ? (
                        <div
                          key={item.title}
                          className={cn(
                              'flex h-8 w-8 items-center justify-center rounded-full bg-gray-50 dark:bg-neutral-900',
                              buttonClassName,
                          )}
                        >
                          {item.customComponent}
                        </div>
                      ) : item.href && !item.external && item.href.startsWith('/') ? (
                      <Link
                        aria-label={item.title}
                        href={item.href}
                        onClick={() => setOpen(false)}
                        key={item.title}
                        className={cn(
                            'flex h-8 w-8 items-center justify-center rounded-full bg-gray-50 dark:bg-neutral-900',
                            item.active && 'bg-primary text-primary-foreground',
                            buttonClassName,
                        )}
                      >
                        <div className="flex items-center justify-center">
                          {item.icon}
                        </div>
                      </Link>
                    ) : item.href ? (
                      <a
                        aria-label={item.title}
                        href={item.href}
                        key={item.title}
                        className={cn(
                            'flex h-8 w-8 items-center justify-center rounded-full bg-gray-50 dark:bg-neutral-900',
                            buttonClassName,
                        )}
                        {...((item.external || item.href.startsWith('https://')) ?
                          {target: '_blank', rel: 'noopener noreferrer'} :
                          {})}
                      >
                        <div className="flex items-center justify-center">
                          {item.icon}
                        </div>
                      </a>
                    ) : (
                      <button
                        aria-label={item.title}
                        onClick={() => { item.onClick?.(); setOpen(false); }}
                        key={item.title}
                        className={cn(
                            'flex h-8 w-8 items-center justify-center rounded-full bg-gray-50 dark:bg-neutral-900',
                            buttonClassName,
                        )}
                      >
                        <div className="flex items-center justify-center">
                          {item.icon}
                        </div>
                      </button>
                    )}
                    </motion.div>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
          <button
            aria-label="展开或收起 Dock"
            aria-expanded={open}
            onClick={toggleOpen}
            className={cn(
                'flex h-8 w-8 items-center justify-center rounded-full bg-gray-50 dark:bg-neutral-800',
                buttonClassName,
            )}
          >
            <motion.div
              animate={{rotate: open ? 180 : 0}}
              transition={{duration: 0.3, ease: 'easeInOut'}}
            >
              <IconLayoutNavbarCollapse className="h-4 w-4 text-neutral-500 dark:text-neutral-400" />
            </motion.div>
          </button>
        </div>
      );
    },
);

FloatingDockMobile.displayName = 'FloatingDockMobile';

const FloatingDockDesktop = memo(
    ({
      items,
      className,
    }: {
    items: FloatingDockItem[];
    className?: string;
  }) => {
      const mouseX = useMotionValue(Infinity);

      const handleMouseMove = useCallback(
          (e: React.MouseEvent) => {
            mouseX.set(e.pageX);
          },
          [mouseX],
      );

      const handleMouseLeave = useCallback(() => {
        mouseX.set(Infinity);
      }, [mouseX]);

      return (
        <motion.div
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          className={cn(
              'mx-auto hidden items-end gap-2 rounded-xl bg-gray-50 px-2 pb-2 md:flex dark:bg-neutral-900',
              className,
          )}
        >
          {(() => {
            const firstRow = items.slice(0, items.findIndex(item => item.title === 'divider') === -1 ? items.length : items.findIndex(item => item.title === 'divider'));
            const dividerIndex = items.findIndex((item) => item.title === 'divider');
            const secondRow = dividerIndex !== -1 ? items.slice(dividerIndex + 1) : [];

            return (
              <>
                <div className="flex items-end gap-2">
                  {firstRow.map((item) => (
                    <IconContainer mouseX={mouseX} key={item.title} {...item} />
                  ))}
                </div>
                {dividerIndex !== -1 && (
                  <div className="flex items-center justify-center px-1 mx-1 self-stretch mt-3">
                    <div className="w-px h-full bg-border"></div>
                  </div>
                )}
                <div className="flex items-end gap-2">
                  {secondRow.map((item) => (
                    <IconContainer mouseX={mouseX} key={item.title} {...item} />
                  ))}
                </div>
              </>
            );
          })()}
        </motion.div>
      );
    },
);

FloatingDockDesktop.displayName = 'FloatingDockDesktop';

const IconContainer = memo(
    ({
      mouseX,
      title,
      icon,
      href,
      onClick,
      tooltip,
      customComponent,
      external,
      active,
    }: {
    mouseX: MotionValue;
    title: string;
    icon: React.ReactNode;
    href?: string;
    onClick?: () => void;
    tooltip?: string;
    customComponent?: React.ReactNode;
    external?: boolean;
    active?: boolean;
  }) => {
      const ref = useRef<HTMLDivElement>(null);

      const distance = useTransform(mouseX, (val) => {
        const bounds = ref.current?.getBoundingClientRect() ?? {x: 0, width: 0};

        return val - bounds.x - bounds.width / 2;
      });

      const widthTransform = useTransform(distance, [-150, 0, 150], [40, 70, 40]);
      const heightTransform = useTransform(
          distance,
          [-150, 0, 150],
          [40, 70, 40],
      );

      const widthTransformIcon = useTransform(
          distance,
          [-150, 0, 150],
          [20, 35, 20],
      );
      const heightTransformIcon = useTransform(
          distance,
          [-150, 0, 150],
          [20, 35, 20],
      );

      const width = useSpring(widthTransform, {
        mass: 0.1,
        stiffness: 150,
        damping: 12,
      });
      const height = useSpring(heightTransform, {
        mass: 0.1,
        stiffness: 150,
        damping: 12,
      });

      const widthIcon = useSpring(widthTransformIcon, {
        mass: 0.1,
        stiffness: 150,
        damping: 12,
      });
      const heightIcon = useSpring(heightTransformIcon, {
        mass: 0.1,
        stiffness: 150,
        damping: 12,
      });

      const [hovered, setHovered] = useState(false);

      const handleMouseEnter = useCallback(() => {
        setHovered(true);
      }, []);

      const handleMouseLeave = useCallback(() => {
        setHovered(false);
      }, []);

      const isInternalLink = Boolean(href && !external && href.startsWith('/'));
      const bubble = (
        <motion.div
          ref={ref}
          style={{width, height}}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          className={cn(
            'relative flex aspect-square items-center justify-center rounded-full cursor-pointer transition-colors',
            active
              ? 'bg-primary text-primary-foreground shadow-sm shadow-primary/30'
              : 'bg-gray-200/90 text-foreground hover:bg-gray-200 dark:bg-neutral-800 dark:hover:bg-neutral-700',
          )}
        >
          <AnimatePresence>
            {hovered && (
              <motion.div
                initial={{opacity: 0, y: 10, x: '-50%'}}
                animate={{opacity: 1, y: 0, x: '-50%'}}
                exit={{opacity: 0, y: 2, x: '-50%'}}
                className="pointer-events-none absolute -top-9 left-1/2 w-fit rounded-lg border border-border bg-popover px-2.5 py-1 text-xs font-medium whitespace-pre text-popover-foreground shadow-md"
              >
                {tooltip || title}
              </motion.div>
            )}
          </AnimatePresence>
          <motion.div
            style={{width: widthIcon, height: heightIcon}}
            className="flex items-center justify-center"
          >
            {customComponent || icon}
          </motion.div>
          {active && (
            <span className="pointer-events-none absolute -bottom-2 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-primary" />
          )}
        </motion.div>
      );

      if (customComponent) {
        return <div aria-label={title}>{bubble}</div>;
      }
      if (isInternalLink && href) {
        return (
          <Link href={href} aria-label={title} className="outline-none">
            {bubble}
          </Link>
        );
      }
      if (href) {
        return (
          <a
            href={href}
            aria-label={title}
            target={external || href.startsWith('https://') ? '_blank' : undefined}
            rel={external || href.startsWith('https://') ? 'noopener noreferrer' : undefined}
            className="outline-none"
          >
            {bubble}
          </a>
        );
      }
      return (
        <button type="button" aria-label={title} onClick={onClick} className="outline-none">
          {bubble}
        </button>
      );
    },
);

IconContainer.displayName = 'IconContainer';
