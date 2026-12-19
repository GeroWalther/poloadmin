<?php
/**
 * Titles, descriptions, social cards, structured data and sitemap entries
 * for the magazine pages, so search engines can find the articles.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Polo_Reader_SEO {

	public static function init() {
		add_filter( 'document_title_parts', array( __CLASS__, 'title' ), 20 );
		add_action( 'wp_head', array( __CLASS__, 'head' ), 1 );
		add_filter( 'get_canonical_url', array( __CLASS__, 'canonical_filter' ) );
		// Our pages are not WordPress posts: stop SEO plugins printing tags for the wrong page.
		add_filter( 'wpseo_frontend_presenters', array( __CLASS__, 'yoast_off' ) );
		add_filter( 'rank_math/frontend/disable', array( __CLASS__, 'is_ours' ) ); // phpcs:ignore WordPress.NamingConventions.ValidHookName
		add_action( 'init', array( __CLASS__, 'sitemap' ) );
	}

	public static function is_ours( $value = false ) {
		return Polo_Reader_Routes::$current ? true : $value;
	}

	public static function yoast_off( $presenters ) {
		return Polo_Reader_Routes::$current ? array() : $presenters;
	}

	private static function excerpt( $text, $length = 160 ) {
		$text = trim( preg_replace( '/\s+/', ' ', wp_strip_all_tags( (string) $text ) ) );
		if ( function_exists( 'mb_strlen' ) && mb_strlen( $text ) > $length ) {
			return rtrim( mb_substr( $text, 0, $length - 1 ) ) . '…';
		}
		return strlen( $text ) > $length ? rtrim( substr( $text, 0, $length - 1 ) ) . '…' : $text;
	}

	private static function first_paragraph( $article ) {
		foreach ( (array) $article['body'] as $node ) {
			if ( isset( $node['t'] ) && 'p' === $node['t'] ) {
				$text = '';
				foreach ( (array) $node['runs'] as $run ) {
					$text .= isset( $run['text'] ) ? $run['text'] : '';
				}
				if ( trim( $text ) ) {
					return $text;
				}
			}
		}
		return '';
	}

	/** title, description, url, image, type for the current page. */
	private static function info() {
		$c = Polo_Reader_Routes::$current;
		if ( ! $c ) {
			return null;
		}
		if ( 'shelf' === $c['view'] ) {
			$latest = $c['issues'] ? $c['issues'][0] : null;
			return array(
				'title'       => Polo_Reader_Settings::get( 'shelf_title' ),
				'description' => sprintf( /* translators: %s: site name */ __( 'Read every issue of %s online.', 'polo-reader' ), get_bloginfo( 'name' ) ),
				'url'         => Polo_Reader_Routes::shelf_url(),
				'image'       => $latest ? $latest['cover_url'] : '',
				'type'        => 'website',
			);
		}
		$issue = $c['issue'];
		if ( 'issue' === $c['view'] ) {
			$headlines = wp_list_pluck( array_slice( $c['articles'], 0, 6 ), 'headline' );
			return array(
				'title'       => trim( ( $issue['publication_name'] ? $issue['publication_name'] . ' – ' : '' ) . $issue['title'] ),
				'description' => self::excerpt( $headlines ? __( 'In this issue: ', 'polo-reader' ) . implode( ' · ', $headlines ) : $issue['title'] ),
				'url'         => Polo_Reader_Routes::issue_url( $issue['slug'] ),
				'image'       => $issue['cover_url'],
				'type'        => 'website',
			);
		}
		$a = $c['article'];
		return array(
			'title'       => $a['headline'],
			'description' => self::excerpt( ! empty( $a['lead'] ) ? $a['lead'] : ( ! empty( $a['subtitle'] ) ? $a['subtitle'] : self::first_paragraph( $a ) ) ),
			'url'         => Polo_Reader_Routes::article_url( $issue['slug'], $a['slug'] ),
			'image'       => ! empty( $a['image_url'] ) ? $a['image_url'] : $issue['cover_url'],
			'type'        => 'article',
		);
	}

	public static function title( $parts ) {
		$info = self::info();
		if ( $info ) {
			$parts['title'] = $info['title'];
		}
		return $parts;
	}

	public static function canonical_filter( $url ) {
		$info = self::info();
		return $info ? $info['url'] : $url;
	}

	public static function head() {
		$info = self::info();
		if ( ! $info ) {
			return;
		}
		// WordPress prints rel=canonical only for singular posts: print ours.
		echo '<link rel="canonical" href="' . esc_url( $info['url'] ) . '">' . "\n";
		echo '<meta name="description" content="' . esc_attr( $info['description'] ) . '">' . "\n";
		echo '<meta property="og:type" content="' . esc_attr( $info['type'] ) . '">' . "\n";
		echo '<meta property="og:title" content="' . esc_attr( $info['title'] ) . '">' . "\n";
		echo '<meta property="og:description" content="' . esc_attr( $info['description'] ) . '">' . "\n";
		echo '<meta property="og:url" content="' . esc_url( $info['url'] ) . '">' . "\n";
		echo '<meta property="og:site_name" content="' . esc_attr( get_bloginfo( 'name' ) ) . '">' . "\n";
		if ( $info['image'] ) {
			echo '<meta property="og:image" content="' . esc_url( $info['image'] ) . '">' . "\n";
			echo '<meta name="twitter:card" content="summary_large_image">' . "\n";
		}

		$c = Polo_Reader_Routes::$current;
		if ( 'article' === $c['view'] ) {
			$a    = $c['article'];
			$data = array(
				'@context'         => 'https://schema.org',
				'@type'            => 'Article',
				'headline'         => self::excerpt( $a['headline'], 110 ),
				'description'      => $info['description'],
				'mainEntityOfPage' => $info['url'],
				'isPartOf'         => array(
					'@type' => 'PublicationIssue',
					'name'  => $c['issue']['title'],
					'url'   => Polo_Reader_Routes::issue_url( $c['issue']['slug'] ),
				),
				'publisher'        => array(
					'@type' => 'Organization',
					'name'  => $c['issue']['publication_name'] ? $c['issue']['publication_name'] : get_bloginfo( 'name' ),
				),
			);
			if ( ! empty( $c['issue']['date_publication'] ) ) {
				$data['datePublished'] = $c['issue']['date_publication'];
			}
			if ( $info['image'] ) {
				$data['image'] = array( $info['image'] );
			}
			if ( ! empty( $a['authors'] ) ) {
				$data['author'] = array_map(
					function ( $name ) {
						return array(
							'@type' => 'Person',
							'name'  => $name,
						);
					},
					(array) $a['authors']
				);
			}
			echo '<script type="application/ld+json">' . wp_json_encode( $data, JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP ) . '</script>' . "\n";
		}
	}

	/** Adds the magazine pages to WordPress's own sitemap (wp-sitemap.xml). */
	public static function sitemap() {
		if ( ! function_exists( 'wp_register_sitemap_provider' ) || ! class_exists( 'WP_Sitemaps_Provider' ) ) {
			return;
		}
		require_once POLO_READER_DIR . 'includes/class-polo-reader-sitemap.php';
		wp_register_sitemap_provider( 'magazine', new Polo_Reader_Sitemap() );
	}
}
