<?php
/**
 * Pretty addresses:
 *   /magazine/                         all issues
 *   /magazine/autumn-2026/             page-turning reader
 *   /magazine/autumn-2026/some-story/  one article as a web page
 * and, for switching issues without reloading the page:
 *   /wp-json/polo-reader/v1/issue/autumn-2026
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Polo_Reader_Routes {

	/** What the current request shows: array( 'view' => ..., 'issue' => ..., 'article' => ... ) or null. */
	public static $current = null;

	public static function init() {
		add_action( 'init', array( __CLASS__, 'add_rules' ) );
		add_filter( 'query_vars', array( __CLASS__, 'query_vars' ) );
		add_action( 'template_redirect', array( __CLASS__, 'resolve' ), 1 );
		add_action( 'template_redirect', array( __CLASS__, 'render' ), 99 );
		add_action( 'rest_api_init', array( __CLASS__, 'rest_routes' ) );
	}

	/** Reader data of one published issue, for the magazine's issue switch. Public: published issues only. */
	public static function rest_routes() {
		register_rest_route(
			'polo-reader/v1',
			'/issue/(?P<slug>[a-z0-9-]+)',
			array(
				'methods'             => 'GET',
				'permission_callback' => '__return_true',
				'args'                => array(
					'slug' => array( 'sanitize_callback' => 'sanitize_title' ),
				),
				'callback'            => function ( WP_REST_Request $request ) {
					$issue = Polo_Reader_Data::issue( $request['slug'] );
					if ( ! $issue ) {
						return new WP_Error( 'polo_reader_not_found', __( 'Issue not found.', 'polo-reader' ), array( 'status' => 404 ) );
					}
					$articles = Polo_Reader_Data::articles( $issue['id'] );
					return rest_ensure_response(
						array(
							'heading'       => Polo_Reader_Render::issue_heading( $issue ),
							'url'           => self::issue_url( $issue['slug'] ),
							'config'        => Polo_Reader_Render::reader_config( $issue, $articles ),
							'contents_html' => Polo_Reader_Render::contents_html( $issue, $articles ),
						)
					);
				},
			)
		);
	}

	public static function base() {
		return Polo_Reader_Settings::get( 'base' );
	}

	public static function add_rules() {
		$base = preg_quote( self::base(), '#' );
		add_rewrite_rule( '^' . $base . '/?$', 'index.php?polo_reader=shelf', 'top' );
		add_rewrite_rule( '^' . $base . '/([^/]+)/?$', 'index.php?polo_reader=issue&polo_issue=$matches[1]', 'top' );
		add_rewrite_rule( '^' . $base . '/([^/]+)/([^/]+)/?$', 'index.php?polo_reader=article&polo_issue=$matches[1]&polo_article=$matches[2]', 'top' );
	}

	public static function query_vars( $vars ) {
		$vars[] = 'polo_reader';
		$vars[] = 'polo_issue';
		$vars[] = 'polo_article';
		return $vars;
	}

	public static function shelf_url() {
		return home_url( user_trailingslashit( self::base() ) );
	}

	public static function issue_url( $issue_slug, $page = 0 ) {
		$url = home_url( user_trailingslashit( self::base() . '/' . rawurlencode( $issue_slug ) ) );
		return $page > 1 ? $url . '#page=' . (int) $page : $url;
	}

	public static function article_url( $issue_slug, $article_slug ) {
		return home_url( user_trailingslashit( self::base() . '/' . rawurlencode( $issue_slug ) . '/' . rawurlencode( $article_slug ) ) );
	}

	/** Loads the data early, so the SEO hooks in wp_head can use it. */
	public static function resolve() {
		$view = get_query_var( 'polo_reader' );
		if ( ! $view ) {
			return;
		}
		$issue_slug   = sanitize_title( (string) get_query_var( 'polo_issue' ) );
		$article_slug = sanitize_title( (string) get_query_var( 'polo_article' ) );

		if ( 'shelf' === $view ) {
			self::$current = array( 'view' => 'shelf', 'issues' => Polo_Reader_Data::issues() );
			return;
		}
		$issue = $issue_slug ? Polo_Reader_Data::issue( $issue_slug ) : null;
		if ( ! $issue ) {
			self::not_found();
			return;
		}
		if ( 'issue' === $view ) {
			self::$current = array(
				'view'     => 'issue',
				'issue'    => $issue,
				'articles' => Polo_Reader_Data::articles( $issue['id'] ),
			);
			return;
		}
		$article = $article_slug ? Polo_Reader_Data::article( $issue['id'], $article_slug ) : null;
		if ( ! $article ) {
			self::not_found();
			return;
		}
		self::$current = array(
			'view'     => 'article',
			'issue'    => $issue,
			'article'  => $article,
			'articles' => Polo_Reader_Data::articles( $issue['id'] ),
		);
	}

	private static function not_found() {
		global $wp_query;
		$wp_query->set_404();
		status_header( 404 );
		nocache_headers();
	}

	public static function render() {
		if ( ! self::$current ) {
			return;
		}
		global $wp_query;
		$wp_query->is_404  = false;
		$wp_query->is_home = false;
		status_header( 200 );
		Polo_Reader_Render::enqueue( self::$current['view'] );

		ob_start();
		switch ( self::$current['view'] ) {
			case 'shelf':
				Polo_Reader_Render::shelf_page( self::$current['issues'] );
				break;
			case 'issue':
				Polo_Reader_Render::issue_page( self::$current['issue'], self::$current['articles'] );
				break;
			case 'article':
				Polo_Reader_Render::article_page( self::$current['issue'], self::$current['article'], self::$current['articles'] );
				break;
		}
		$content = ob_get_clean();
		self::output_in_theme( $content );
		exit;
	}

	/** Wraps our HTML in the theme's header and footer (classic and block themes). */
	private static function output_in_theme( $content ) {
		if ( function_exists( 'wp_is_block_theme' ) && wp_is_block_theme() ) {
			$header = do_blocks( '<!-- wp:template-part {"slug":"header","tagName":"header"} /-->' );
			$footer = do_blocks( '<!-- wp:template-part {"slug":"footer","tagName":"footer"} /-->' );
			?><!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1">
<?php
if ( ! current_theme_supports( 'title-tag' ) ) {
	echo '<title>' . wp_get_document_title() . '</title>' . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput -- escaped by wp_get_document_title()
}
wp_head();
?>
</head>
<body <?php body_class( 'polo-reader-body' ); ?>>
<?php wp_body_open(); ?>
<div class="wp-site-blocks">
<?php echo $header; // phpcs:ignore WordPress.Security.EscapeOutput -- rendered by WordPress ?>
<main class="polo-reader-main"><?php echo $content; // phpcs:ignore WordPress.Security.EscapeOutput -- escaped in Polo_Reader_Render ?></main>
<?php echo $footer; // phpcs:ignore WordPress.Security.EscapeOutput -- rendered by WordPress ?>
</div>
<?php wp_footer(); ?>
</body>
</html>
			<?php
			return;
		}
		add_filter(
			'body_class',
			function ( $classes ) {
				$classes[] = 'polo-reader-body';
				return $classes;
			}
		);
		get_header();
		echo '<main class="polo-reader-main">' . $content . '</main>'; // phpcs:ignore WordPress.Security.EscapeOutput -- escaped in Polo_Reader_Render
		get_footer();
	}
}
