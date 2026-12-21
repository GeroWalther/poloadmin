<?php
/**
 * HTML for the shelf, the reader and article pages. All text from the
 * database is escaped here.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Polo_Reader_Render {

	public static function enqueue( $view ) {
		wp_enqueue_style( 'polo-reader', POLO_READER_URL . 'assets/reader.css', array(), POLO_READER_VERSION );
		if ( in_array( $view, array( 'issue', 'shelf', 'magazine' ), true ) ) {
			wp_enqueue_script( 'polo-reader-pageflip', POLO_READER_URL . 'assets/vendor/page-flip.browser.js', array(), '2.0.7', true );
			wp_enqueue_script( 'polo-reader', POLO_READER_URL . 'assets/reader.js', array( 'polo-reader-pageflip' ), POLO_READER_VERSION, true );
		} elseif ( 'article' === $view ) {
			wp_enqueue_script( 'polo-reader-article', POLO_READER_URL . 'assets/reader.js', array(), POLO_READER_VERSION, true );
		}
	}

	private static function date_label( $issue ) {
		if ( empty( $issue['date_publication'] ) ) {
			return '';
		}
		$ts = strtotime( $issue['date_publication'] );
		return $ts ? date_i18n( 'F Y', $ts ) : '';
	}

	/* ------------------------------------------------------------------ */
	/* Shelf                                                               */

	private static function shelf_grid( $issues ) {
		if ( ! $issues ) {
			echo '<p class="pr-empty">' . esc_html__( 'No issues are online yet.', 'polo-reader' ) . '</p>';
			return;
		}
		echo '<ul class="pr-shelf">';
		foreach ( $issues as $i => $issue ) {
			$url = Polo_Reader_Routes::issue_url( $issue['slug'] );
			echo '<li class="pr-shelf-item">';
			echo '<a href="' . esc_url( $url ) . '">';
			if ( ! empty( $issue['cover_url'] ) ) {
				echo '<img src="' . esc_url( $issue['cover_url'] ) . '" alt="' . esc_attr( sprintf( /* translators: %s: issue name */ __( 'Cover of %s', 'polo-reader' ), $issue['title'] ) ) . '"' . ( $i > 3 ? ' loading="lazy"' : '' ) . ' width="400" height="514">';
			}
			echo '<span class="pr-shelf-title">' . esc_html( $issue['title'] ) . '</span>';
			echo '</a></li>';
		}
		echo '</ul>';
	}

	public static function shelf_page( $issues ) {
		echo '<div class="pr-wrap pr-wrap-wide">';
		echo self::magazine_html( $issues, 'h1' ); // phpcs:ignore WordPress.Security.EscapeOutput -- escaped in magazine_html
		echo '</div>';
	}

	public static function shortcode_shelf() {
		self::enqueue( 'shelf' );
		ob_start();
		self::shelf_grid( Polo_Reader_Data::issues() );
		return ob_get_clean();
	}

	public static function shortcode_latest() {
		self::enqueue( 'shelf' );
		$issues = Polo_Reader_Data::issues();
		if ( ! $issues ) {
			return '';
		}
		$issue = $issues[0];
		$url   = Polo_Reader_Routes::issue_url( $issue['slug'] );
		$html  = '<div class="pr-latest"><a href="' . esc_url( $url ) . '">';
		if ( ! empty( $issue['cover_url'] ) ) {
			$html .= '<img src="' . esc_url( $issue['cover_url'] ) . '" alt="' . esc_attr( $issue['title'] ) . '" width="400" height="514">';
		}
		$html .= '<span class="pr-shelf-title">' . esc_html( $issue['title'] ) . '</span>';
		$html .= '<span class="pr-button">' . esc_html__( 'Read now', 'polo-reader' ) . '</span></a></div>';
		return $html;
	}

	/* ------------------------------------------------------------------ */
	/* Issue: page-turning reader                                          */

	/** Heading of an issue, e.g. "Polo & Lifestyle – The London Magazine – Autumn 2026". */
	public static function issue_heading( $issue ) {
		return trim( ( ! empty( $issue['publication_name'] ) ? $issue['publication_name'] . ' – ' : '' ) . $issue['title'] );
	}

	/** What the reader script needs: page pictures, thumbnails, articles per page, texts. */
	public static function reader_config( $issue, $articles ) {
		$pages  = is_array( $issue['pages'] ) ? $issue['pages'] : array();
		$thumbs = is_array( $issue['thumbs'] ) ? $issue['thumbs'] : array();
		return array(
			'slug'     => $issue['slug'],
			'title'    => $issue['title'],
			'pages'    => array_values(
				array_map(
					function ( $p ) {
						return array(
							'n'   => (int) $p['n'],
							'src' => esc_url_raw( $p['src'] ),
							'w'   => (int) $p['w'],
							'h'   => (int) $p['h'],
						);
					},
					$pages
				)
			),
			'thumbs'   => array_values(
				array_map(
					function ( $t ) {
						return array(
							'n'   => (int) $t['n'],
							'src' => esc_url_raw( $t['src'] ),
						);
					},
					$thumbs
				)
			),
			'articles' => array_values(
				array_map(
					function ( $a ) use ( $issue ) {
						return array(
							'headline' => $a['headline'],
							'url'      => Polo_Reader_Routes::article_url( $issue['slug'], $a['slug'] ),
							'pages'    => array_map( 'intval', (array) $a['pages'] ),
						);
					},
					$articles
				)
			),
			'i18n'     => array(
				'page'      => __( 'Page', 'polo-reader' ),
				'of'        => __( 'of', 'polo-reader' ),
				'readText'  => __( 'Read as text', 'polo-reader' ),
				'hintMouse' => __( 'Click the arrows, click a page or drag its corner to turn the page.', 'polo-reader' ),
				'hintTouch' => __( 'Swipe or tap the arrows to turn the page.', 'polo-reader' ),
			),
		);
	}

	/** The reader: toolbar, the book between two arrows, links to the articles, page overview. */
	public static function reader_html( $issue, $articles ) {
		$pages = is_array( $issue['pages'] ) ? $issue['pages'] : array();
		$first = $pages ? $pages[0] : null;
		$arrow = '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
		ob_start();
		?>
		<div class="polo-reader" data-hash data-config="<?php echo esc_attr( wp_json_encode( self::reader_config( $issue, $articles ) ) ); ?>">
			<div class="pr-toolbar">
				<span class="pr-counter" aria-live="polite"></span>
				<span class="pr-spacer"></span>
				<button type="button" class="pr-btn pr-grid-toggle" aria-expanded="false"><?php esc_html_e( 'All pages', 'polo-reader' ); ?></button>
				<button type="button" class="pr-btn pr-zoom" aria-pressed="false"><?php esc_html_e( 'Zoom', 'polo-reader' ); ?></button>
				<button type="button" class="pr-btn pr-full"><?php esc_html_e( 'Full screen', 'polo-reader' ); ?></button>
			</div>
			<div class="pr-stage" tabindex="0" aria-label="<?php esc_attr_e( 'Magazine pages. Use the arrow keys to turn pages.', 'polo-reader' ); ?>">
				<div class="pr-book-slot">
					<?php if ( $first ) : ?>
						<img class="pr-first-page" src="<?php echo esc_url( $first['src'] ); ?>" width="<?php echo (int) $first['w']; ?>" height="<?php echo (int) $first['h']; ?>" alt="<?php esc_attr_e( 'Page 1', 'polo-reader' ); ?>">
					<?php endif; ?>
				</div>
				<button type="button" class="pr-arrow pr-prev" aria-label="<?php esc_attr_e( 'Previous page', 'polo-reader' ); ?>"><?php echo $arrow; // phpcs:ignore WordPress.Security.EscapeOutput -- static SVG ?></button>
				<button type="button" class="pr-arrow pr-next" aria-label="<?php esc_attr_e( 'Next page', 'polo-reader' ); ?>"><?php echo $arrow; // phpcs:ignore WordPress.Security.EscapeOutput -- static SVG ?></button>
			</div>
			<p class="pr-hint"></p>
			<div class="pr-page-articles"></div>
			<div class="pr-grid" hidden></div>
		</div>
		<?php
		return ob_get_clean();
	}

	/** "In this issue": every article with its section and page. */
	public static function contents_html( $issue, $articles ) {
		if ( ! $articles ) {
			return '';
		}
		ob_start();
		?>
		<ul>
			<?php foreach ( $articles as $a ) : ?>
				<li>
					<a href="<?php echo esc_url( Polo_Reader_Routes::article_url( $issue['slug'], $a['slug'] ) ); ?>">
						<?php if ( ! empty( $a['section'] ) ) : ?><span class="pr-section"><?php echo esc_html( $a['section'] ); ?></span><?php endif; ?>
						<span class="pr-contents-title"><?php echo esc_html( $a['headline'] ); ?></span>
						<?php if ( ! empty( $a['subtitle'] ) ) : ?><span class="pr-contents-sub"><?php echo esc_html( $a['subtitle'] ); ?></span><?php endif; ?>
					</a>
					<span class="pr-contents-page"><?php echo esc_html( sprintf( /* translators: %d: page number */ __( 'p. %d', 'polo-reader' ), (int) ( isset( $a['pages'][0] ) ? $a['pages'][0] : 0 ) ) ); ?></span>
				</li>
			<?php endforeach; ?>
		</ul>
		<?php
		return ob_get_clean();
	}

	public static function issue_page( $issue, $articles ) {
		?>
		<div class="pr-wrap pr-wrap-wide">
			<nav class="pr-breadcrumb"><a href="<?php echo esc_url( Polo_Reader_Routes::shelf_url() ); ?>"><?php echo esc_html( Polo_Reader_Settings::get( 'shelf_title' ) ); ?></a> <span aria-hidden="true">›</span> <span><?php echo esc_html( $issue['title'] ); ?></span></nav>
			<h1 class="pr-page-title"><?php echo esc_html( self::issue_heading( $issue ) ); ?></h1>
			<?php echo self::reader_html( $issue, $articles ); // phpcs:ignore WordPress.Security.EscapeOutput -- escaped in reader_html ?>
			<?php if ( $articles ) : ?>
				<section class="pr-contents">
					<h2><?php esc_html_e( 'In this issue', 'polo-reader' ); ?></h2>
					<?php echo self::contents_html( $issue, $articles ); // phpcs:ignore WordPress.Security.EscapeOutput -- escaped in contents_html ?>
				</section>
			<?php endif; ?>
		</div>
		<?php
	}

	/* ------------------------------------------------------------------ */
	/* Magazine: the newest issue open in the reader, the others below     */

	/**
	 * The issue to open: ?issue=<slug> if it is published, else the newest.
	 *
	 * @param array $issues Published issues, newest first.
	 * @return array|null array( issue, articles ) or null.
	 */
	public static function featured( $issues ) {
		if ( ! $issues ) {
			return null;
		}
		$slug = $issues[0]['slug'];
		if ( isset( $_GET['issue'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification -- read-only choice of what to show
			$wanted = sanitize_title( wp_unslash( $_GET['issue'] ) ); // phpcs:ignore WordPress.Security.NonceVerification
			foreach ( $issues as $i ) {
				if ( $i['slug'] === $wanted ) {
					$slug = $wanted;
				}
			}
		}
		$issue = Polo_Reader_Data::issue( $slug );
		if ( ! $issue ) {
			return null;
		}
		return array( $issue, Polo_Reader_Data::articles( $issue['id'] ) );
	}

	/**
	 * @param array  $issues      Published issues, newest first.
	 * @param string $heading_tag h1 on the magazine page, h2 inside other pages.
	 * @param bool   $full_width  Stretch to the full width of the window.
	 */
	public static function magazine_html( $issues, $heading_tag = 'h2', $full_width = false ) {
		$featured = self::featured( $issues );
		if ( ! $featured ) {
			return '<p class="pr-empty">' . esc_html__( 'No issues are online yet.', 'polo-reader' ) . '</p>';
		}
		list( $issue, $articles ) = $featured;
		$tag    = 'h1' === $heading_tag ? 'h1' : 'h2';
		$others = count( $issues ) > 1;
		ob_start();
		?>
		<div class="pr-magazine<?php echo $full_width ? ' pr-magazine-full' : ''; ?>" data-rest="<?php echo esc_url( rest_url( 'polo-reader/v1/issue/' ) ); ?>" data-current="<?php echo esc_attr( $issue['slug'] ); ?>" data-default="<?php echo esc_attr( $issues[0]['slug'] ); ?>">
			<div class="pr-featured">
				<<?php echo $tag; // phpcs:ignore WordPress.Security.EscapeOutput -- h1 or h2 ?> class="pr-page-title pr-featured-title"><?php echo esc_html( self::issue_heading( $issue ) ); ?></<?php echo $tag; // phpcs:ignore WordPress.Security.EscapeOutput ?>>
				<?php echo self::reader_html( $issue, $articles ); // phpcs:ignore WordPress.Security.EscapeOutput -- escaped in reader_html ?>
			</div>
			<section class="pr-more"<?php echo $others ? '' : ' hidden'; ?>>
				<h2><?php esc_html_e( 'More issues', 'polo-reader' ); ?></h2>
				<ul class="pr-shelf">
					<?php foreach ( $issues as $i => $item ) : ?>
						<li class="pr-shelf-item" data-slug="<?php echo esc_attr( $item['slug'] ); ?>"<?php echo $item['slug'] === $issue['slug'] ? ' hidden' : ''; ?>>
							<a href="<?php echo esc_url( Polo_Reader_Routes::issue_url( $item['slug'] ) ); ?>">
								<?php if ( ! empty( $item['cover_url'] ) ) : ?>
									<img src="<?php echo esc_url( $item['cover_url'] ); ?>" alt="<?php echo esc_attr( sprintf( /* translators: %s: issue name */ __( 'Cover of %s', 'polo-reader' ), $item['title'] ) ); ?>" loading="lazy" width="400" height="514">
								<?php endif; ?>
								<span class="pr-shelf-title"><?php echo esc_html( $item['title'] ); ?></span>
							</a>
						</li>
					<?php endforeach; ?>
				</ul>
			</section>
			<details class="pr-contents pr-featured-contents-box">
				<summary><?php esc_html_e( 'In this issue', 'polo-reader' ); ?></summary>
				<div class="pr-featured-contents"><?php echo self::contents_html( $issue, $articles ); // phpcs:ignore WordPress.Security.EscapeOutput -- escaped in contents_html ?></div>
			</details>
		</div>
		<?php
		return ob_get_clean();
	}

	/** [polo_magazine] — the newest issue open, the others below. width="full" stretches it to the window. */
	public static function shortcode_magazine( $atts ) {
		$atts = shortcode_atts( array( 'width' => '' ), $atts, 'polo_magazine' );
		self::enqueue( 'magazine' );
		return self::magazine_html( Polo_Reader_Data::issues(), 'h2', 'full' === $atts['width'] );
	}

	/* ------------------------------------------------------------------ */
	/* Article                                                             */

	private static function runs_html( $runs ) {
		$html = '';
		foreach ( (array) $runs as $run ) {
			$text = isset( $run['text'] ) ? esc_html( $run['text'] ) : '';
			$html .= ! empty( $run['i'] ) ? '<em>' . $text . '</em>' : $text;
		}
		return $html;
	}

	private static function figure_html( $node, $alt, $lazy ) {
		$html  = '<figure class="pr-figure">';
		$html .= '<img src="' . esc_url( $node['src'] ) . '" width="' . (int) $node['w'] . '" height="' . (int) $node['h'] . '" alt="' . esc_attr( ! empty( $node['caption'] ) ? $node['caption'] : $alt ) . '"' . ( $lazy ? ' loading="lazy"' : '' ) . ' decoding="async">';
		if ( ! empty( $node['caption'] ) || ! empty( $node['credit'] ) ) {
			$html .= '<figcaption>';
			if ( ! empty( $node['caption'] ) ) {
				$html .= esc_html( $node['caption'] );
			}
			if ( ! empty( $node['credit'] ) ) {
				$html .= ' <span class="pr-credit">© ' . esc_html( $node['credit'] ) . '</span>';
			}
			$html .= '</figcaption>';
		}
		return $html . '</figure>';
	}

	public static function body_html( $body, $alt ) {
		$html    = '';
		$gallery = array();
		$images  = 0;
		$flush   = function () use ( &$gallery, &$html, $alt, &$images ) {
			if ( ! $gallery ) {
				return;
			}
			$html .= count( $gallery ) > 1 ? '<div class="pr-gallery">' : '';
			foreach ( $gallery as $g ) {
				$html .= self::figure_html( $g, $alt, $images++ > 0 );
			}
			$html   .= count( $gallery ) > 1 ? '</div>' : '';
			$gallery = array();
		};
		foreach ( (array) $body as $node ) {
			$type = isset( $node['t'] ) ? $node['t'] : '';
			if ( 'img' === $type ) {
				if ( ! empty( $node['src'] ) ) {
					$gallery[] = $node;
				}
				continue;
			}
			$flush();
			switch ( $type ) {
				case 'p':
					$html .= '<p>' . self::runs_html( isset( $node['runs'] ) ? $node['runs'] : array() ) . '</p>';
					break;
				case 'h2':
					$html .= '<h2>' . esc_html( $node['text'] ) . '</h2>';
					break;
				case 'quote':
					$html .= '<blockquote class="pr-quote"><p>' . esc_html( $node['text'] ) . '</p>';
					if ( ! empty( $node['credit'] ) ) {
						$html .= '<cite>' . esc_html( $node['credit'] ) . '</cite>';
					}
					$html .= '</blockquote>';
					break;
				case 'ul':
				case 'ol':
					$html .= '<' . $type . '>';
					foreach ( (array) $node['items'] as $item ) {
						$html .= '<li>' . esc_html( $item ) . '</li>';
					}
					$html .= '</' . $type . '>';
					break;
			}
		}
		$flush();
		return $html;
	}

	public static function article_page( $issue, $article, $articles ) {
		$index = 0;
		foreach ( $articles as $i => $a ) {
			if ( $a['slug'] === $article['slug'] ) {
				$index = $i;
			}
		}
		$prev  = $index > 0 ? $articles[ $index - 1 ] : null;
		$next  = $index < count( $articles ) - 1 ? $articles[ $index + 1 ] : null;
		$pages = array_map( 'intval', (array) $article['pages'] );
		$first = $pages ? $pages[0] : 1;
		?>
		<div class="pr-wrap">
			<article class="pr-article">
				<nav class="pr-breadcrumb">
					<a href="<?php echo esc_url( Polo_Reader_Routes::shelf_url() ); ?>"><?php echo esc_html( Polo_Reader_Settings::get( 'shelf_title' ) ); ?></a>
					<span aria-hidden="true">›</span>
					<a href="<?php echo esc_url( Polo_Reader_Routes::issue_url( $issue['slug'] ) ); ?>"><?php echo esc_html( $issue['title'] ); ?></a>
				</nav>
				<header class="pr-article-head">
					<?php if ( ! empty( $article['section'] ) ) : ?>
						<p class="pr-section"><?php echo esc_html( $article['section'] ); ?></p>
					<?php endif; ?>
					<h1><?php echo esc_html( $article['headline'] ); ?></h1>
					<?php if ( ! empty( $article['subtitle'] ) ) : ?>
						<p class="pr-subtitle"><?php echo esc_html( $article['subtitle'] ); ?></p>
					<?php endif; ?>
					<?php if ( ! empty( $article['authors'] ) ) : ?>
						<p class="pr-byline"><?php echo esc_html( sprintf( /* translators: %s: author names */ __( 'By %s', 'polo-reader' ), implode( ', ', (array) $article['authors'] ) ) ); ?></p>
					<?php endif; ?>
					<div class="pr-textsize" role="group" aria-label="<?php esc_attr_e( 'Text size', 'polo-reader' ); ?>">
						<button type="button" class="pr-btn" data-size="-1" aria-label="<?php esc_attr_e( 'Smaller text', 'polo-reader' ); ?>">A−</button>
						<button type="button" class="pr-btn" data-size="1" aria-label="<?php esc_attr_e( 'Larger text', 'polo-reader' ); ?>">A+</button>
					</div>
				</header>
				<?php if ( ! empty( $article['lead'] ) ) : ?>
					<p class="pr-lead"><?php echo esc_html( $article['lead'] ); ?></p>
				<?php endif; ?>
				<div class="pr-body">
					<?php echo self::body_html( $article['body'], $article['headline'] ); // phpcs:ignore WordPress.Security.EscapeOutput -- escaped in body_html ?>
				</div>
				<?php if ( ! empty( $article['credits'] ) ) : ?>
					<p class="pr-credits"><?php echo esc_html( $article['credits'] ); ?></p>
				<?php endif; ?>
				<p class="pr-view-page">
					<a class="pr-button" href="<?php echo esc_url( Polo_Reader_Routes::issue_url( $issue['slug'], $first ) ); ?>">
						<?php echo esc_html( sprintf( /* translators: %d: page number */ __( 'See it on page %d of the magazine', 'polo-reader' ), $first ) ); ?>
					</a>
				</p>
				<nav class="pr-article-nav">
					<?php if ( $prev ) : ?>
						<a class="pr-prev-article" href="<?php echo esc_url( Polo_Reader_Routes::article_url( $issue['slug'], $prev['slug'] ) ); ?>"><span><?php esc_html_e( 'Previous', 'polo-reader' ); ?></span><?php echo esc_html( $prev['headline'] ); ?></a>
					<?php endif; ?>
					<?php if ( $next ) : ?>
						<a class="pr-next-article" href="<?php echo esc_url( Polo_Reader_Routes::article_url( $issue['slug'], $next['slug'] ) ); ?>"><span><?php esc_html_e( 'Next', 'polo-reader' ); ?></span><?php echo esc_html( $next['headline'] ); ?></a>
					<?php endif; ?>
				</nav>
			</article>
		</div>
		<?php
	}
}
