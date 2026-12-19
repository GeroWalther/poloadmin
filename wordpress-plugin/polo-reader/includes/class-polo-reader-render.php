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
		if ( in_array( $view, array( 'issue', 'article' ), true ) ) {
			wp_enqueue_script( 'polo-reader', POLO_READER_URL . 'assets/reader.js', array(), POLO_READER_VERSION, true );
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
		echo '<div class="pr-wrap">';
		echo '<h1 class="pr-page-title">' . esc_html( Polo_Reader_Settings::get( 'shelf_title' ) ) . '</h1>';
		self::shelf_grid( $issues );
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

	public static function issue_page( $issue, $articles ) {
		$pages  = is_array( $issue['pages'] ) ? $issue['pages'] : array();
		$thumbs = is_array( $issue['thumbs'] ) ? $issue['thumbs'] : array();
		$config = array(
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
			),
		);
		$first = $pages ? $pages[0] : null;
		?>
		<div class="pr-wrap pr-wrap-wide">
			<nav class="pr-breadcrumb"><a href="<?php echo esc_url( Polo_Reader_Routes::shelf_url() ); ?>"><?php echo esc_html( Polo_Reader_Settings::get( 'shelf_title' ) ); ?></a> <span aria-hidden="true">›</span> <span><?php echo esc_html( $issue['title'] ); ?></span></nav>
			<h1 class="pr-page-title"><?php echo esc_html( trim( ( $issue['publication_name'] ? $issue['publication_name'] . ' – ' : '' ) . $issue['title'] ) ); ?></h1>

			<div class="polo-reader" data-config="<?php echo esc_attr( wp_json_encode( $config ) ); ?>">
				<div class="pr-toolbar">
					<button type="button" class="pr-btn pr-prev" aria-label="<?php esc_attr_e( 'Previous page', 'polo-reader' ); ?>">‹</button>
					<span class="pr-counter" aria-live="polite"></span>
					<button type="button" class="pr-btn pr-next" aria-label="<?php esc_attr_e( 'Next page', 'polo-reader' ); ?>">›</button>
					<span class="pr-spacer"></span>
					<button type="button" class="pr-btn pr-grid-toggle" aria-expanded="false"><?php esc_html_e( 'All pages', 'polo-reader' ); ?></button>
					<button type="button" class="pr-btn pr-zoom" aria-pressed="false"><?php esc_html_e( 'Zoom', 'polo-reader' ); ?></button>
					<button type="button" class="pr-btn pr-full"><?php esc_html_e( 'Full screen', 'polo-reader' ); ?></button>
				</div>
				<div class="pr-stage" tabindex="0" aria-label="<?php esc_attr_e( 'Magazine pages. Use the arrow keys to turn pages.', 'polo-reader' ); ?>">
					<div class="pr-spread">
						<?php if ( $first ) : ?>
							<img class="pr-page" src="<?php echo esc_url( $first['src'] ); ?>" width="<?php echo (int) $first['w']; ?>" height="<?php echo (int) $first['h']; ?>" alt="<?php esc_attr_e( 'Page 1', 'polo-reader' ); ?>">
						<?php endif; ?>
					</div>
					<button type="button" class="pr-hit pr-hit-prev" tabindex="-1" aria-hidden="true"></button>
					<button type="button" class="pr-hit pr-hit-next" tabindex="-1" aria-hidden="true"></button>
				</div>
				<div class="pr-page-articles"></div>
				<div class="pr-grid" hidden></div>
			</div>

			<?php if ( $articles ) : ?>
				<section class="pr-contents">
					<h2><?php esc_html_e( 'In this issue', 'polo-reader' ); ?></h2>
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
				</section>
			<?php endif; ?>
		</div>
		<?php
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
